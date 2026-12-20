# GridFS storage + chat removal — design

Date: 2026-12-19 · Status: pending approval

## Intent

- Pieces over the store guard currently have their newest state **silently dropped**:
  `storePiece` logs and returns when `state.byteLength > 14MB` (`server/persistence.ts`),
  so the next reload serves stale art. GridFS removes the ceiling: oversized buffers get
  stored instead of discarded.
- Chat is removed as a feature. Note: chat is already capped at 500 messages
  (`ChatPanel.tsx:26`), so removal is a feature decision, not size relief.

## Goals

- Persist documents of arbitrary size (well past 16MB) via GridFS.
- Zero behavior change for existing small pieces — they stay in the `yDoc` field.
- Remove chat UI; stop writing chat; reclaim orphaned `chat` arrays from existing docs.

## Non-goals

- Yjs subdocuments — rejected: renderer and sync need every layer anyway, so subdocs
  would only solve the size limit, which GridFS solves more simply.
- Compression — rejected: band-aid that complicates every read path.
- Stroke-instruction compaction / size probe — separate follow-up, not approved here.
- Preserving chat content anywhere — deletion is the whole point.

## Constraints

- `storePiece` must never throw (Hocuspocus rethrows store-hook rejections as unhandled,
  crashing the process) — contract preserved.
- Fetch must never return `null` on an I/O error: `null` hands the client an empty
  document whose first store overwrites the real piece (same reasoning as
  `assertDatabaseConnected`). Errors throw.
- `app/engine/` stays free of React/DOM (chat cleanup lives in `schema.ts`, client-side).
- Server code imports `database/...` bare paths; strict TS, `verbatimModuleSyntax`.
- No new dependencies — mongoose ships GridFS.

## Approaches considered

1. **GridFS with a size threshold (chosen).** Docs ≤ 14MB keep the current field write —
   no change for the 99% of pieces that are small; only docs that would today be dropped
   move to GridFS. Minimal blast radius, no migration script.
2. **Yjs subdocuments.** Native scale-out but a project: schema, rendering, persistence
   and sync-timing rework for a limit GridFS already solves.
3. **gzip in the store hook.** ~2–4× headroom for almost nothing, but every read path
   gains format detection and it doesn't change that live art never shrinks.

## Design

**Schema** (`database/schema.ts`): add `yDocStorage?: "gridfs"` to the Piece schema;
`yDoc` becomes nullable/optional. No other fields change.

**Store path** (`server/app.ts` store hook → `server/persistence.ts`):
- `state.byteLength > MAX_STORE_BYTES` (14MB) → GridFS: upload the buffer to bucket
  `ydocs` under filename = piece id (deleting any existing file for that filename first,
  so chunks don't accumulate), then update the Piece to `{ yDoc: null, yDocStorage: "gridfs" }`.
- Otherwise → current field write; also clear a stale `"gridfs"` marker if the doc ever
  shrinks below the threshold (one line; art is append-only so this is rare).
- Keep the per-document `writeQueue` serialization around whichever write runs.

**Fetch path**: if `yDocStorage === "gridfs"` → download the buffer from GridFS; on any
error **throw**, never return null. Otherwise serve the `yDoc` field as today.

**Migration**: none required. Every existing doc is by definition under 16MB (bigger
ones were never stored), and the read path accepts both shapes. Oversized pieces migrate
on their first store after deploy.

**Chat removal**:
- Delete `app/components/chat/ChatPanel.tsx`; drop the `chat` entry from
  `app/components/dock/defaultPanels.ts` and the chat assertions in `dock.test.ts`.
- One-time cleanup via a new `removeChat(doc)` function, called from the same client-side `synced` hook in `YContext.tsx` that runs `ensureSchema` (`ensureSchema` itself can't host it — it early-returns for docs already at schema v2, which is every existing piece):
  if a `chat` map/array exists with length > 0, delete it in a transaction with an
  untracked origin (UndoManager only tracks the local clientID, so undo never sees it).
  Converges across tabs; each client's own `ensureSchema` no-ops once chat is empty.

**Tests**: unit-test the decision logic (size → storage path, marker routing, stale-marker
clear) as pure functions. GridFS I/O itself is integration — verified by a browser smoke
pass, not new test infrastructure. Add smoke items: old piece with chat loads chat-free;
an oversized piece survives a reload (generate one via script if needed).

## My calls (correctable)

- Threshold = the existing 14MB guard; GridFS is the fallback, not the default.
- Marker field `yDocStorage: "gridfs"`; no migration script.
- Chat cleanup via a separate `removeChat` called from the synced hook, untracked origin, no content preservation.
- Fetch errors throw; null is reserved for "no such piece".

## Left to the builder

- Exact GridFS API wiring against this mongoose version (download-to-buffer vs stream,
  `drop()` semantics for overwrite, bucket lifetime).
- Where the GridFS helpers live (likely `server/persistence.ts` next to `storePiece`,
  with the db handle from `DatabaseContext`).
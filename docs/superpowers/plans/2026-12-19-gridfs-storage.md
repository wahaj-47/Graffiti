# GridFS storage + chat removal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist oversized pieces in GridFS instead of silently dropping them, and remove the chat feature.

**Architecture:** Two independent changes. (1) Chat: delete the UI, drop its dock registry entry, sanitize saved layouts, and delete orphaned `chat` arrays client-side via a one-time transaction. (2) GridFS: a `yDocStorage: "gridfs"` marker on the Piece schema routes reads; the store hook sends states over the existing 14MB guard to GridFS instead of refusing them; small pieces keep the current field write untouched. No migration script — every existing doc is under 16MB by definition, and the read path accepts both shapes.

**Tech Stack:** Mongoose 8 GridFS (`GridFSBucket`), Yjs 13.6, React Router 7, Vitest (node env), TypeScript strict + `verbatimModuleSyntax`.

**Spec:** `docs/superpowers/specs/2026-12-19-gridfs-storage-design.md`

## Global Constraints

- `storePiece` must never throw (Hocuspocus rethrows store-hook rejections as unhandled, crashing the process).
- Fetch must never return `null` on an I/O error — `null` hands the client an empty doc whose first store overwrites the real piece. Errors throw.
- `app/engine/` stays free of React/DOM imports.
- Server code imports `database/...` bare paths (resolved via `baseUrl`); app code uses `~/` for `app/`.
- Strict TS, `verbatimModuleSyntax` (`import type` for type-only imports); Prettier printWidth 120.
- No new dependencies — mongoose ships GridFS.
- Verify with `npm run typecheck` and `npm test` after each task.

## Review Focus

- A browser with a saved dock layout that still contains the `chat` panel id renders a broken/blank panel — `loadLayout` must strip it (test: Task 1, Step 5).
- An oversized store must not race a field write for the same piece — the GridFS upload goes inside the existing per-document `writeQueue` callback (test: Task 2, Steps 2–3).
- `storeGridFS` must upload the file **before** marking the piece — reversed order leaves a marker pointing at a missing file, making the piece unreadable (code order; review, not testable headlessly).
- A GridFS piece whose file is missing must throw from fetch, never return `null` (code shape; smoke item in Task 2).
- `removeChat`'s transaction must use a non-clientID origin so UndoManager never captures it (same pattern as `ensureSchema`'s `"schema"` origin; review).

---

### Task 1: Remove chat feature

**Files:**
- Delete: `app/components/chat/ChatPanel.tsx`
- Modify: `app/engine/schema.ts` (remove `ChatMessage` interface, add `removeChat`)
- Modify: `app/context/YContext.tsx` (call `removeChat` on synced)
- Modify: `app/components/dock/defaultPanels.ts` (drop chat step)
- Modify: `app/components/dock/DockLayout.tsx` (drop ChatPanel import + registry entry)
- Modify: `app/components/dock/persistence.ts` (sanitize saved layouts)
- Modify: `app/components/dock/dock.test.ts` (drop chat assertions, add sanitize test)
- Test: `app/engine/schema.test.ts` (removeChat tests)

**Interfaces:**
- Consumes: nothing.
- Produces: `removeChat(doc: Doc): void` in `app/engine/schema.ts` (used by `YContext.tsx`); `loadLayout()` now returns sanitized layouts (same signature).

- [ ] **Step 1: Write the failing removeChat tests**

In `app/engine/schema.test.ts` (imports already have `Doc` from `yjs`; add `removeChat` to the `./schema` import):

```ts
describe("removeChat", () => {
  it("deletes a non-empty chat array and stays idempotent", () => {
    const doc = new Doc();
    doc.getArray("chat").push([{ text: "hi" }]);
    removeChat(doc);
    expect(doc.getArray("chat").length).toBe(0);
    removeChat(doc);
    expect(doc.getArray("chat").length).toBe(0);
  });

  it("is a no-op on a doc without chat", () => {
    const doc = new Doc();
    removeChat(doc);
    expect(doc.getArray("chat").length).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/engine/schema.test.ts`
Expected: FAIL — `removeChat` is not exported from `./schema`.

- [ ] **Step 3: Implement `removeChat(doc: Doc): void` in `app/engine/schema.ts`**

Get the array, return early when empty, delete in a transaction with a non-clientID origin (UndoManager only tracks the local clientID, so undo never sees it — same pattern as the `"schema"` origin in `ensureSchema`):

```ts
/** Deletes the chat array left behind by the removed chat feature. Idempotent. */
export function removeChat(doc: Doc): void {
  const chat = doc.getArray<unknown>("chat");
  if (chat.length === 0) return;
  doc.transact(() => chat.delete(0, chat.length), "chat-cleanup");
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/engine/schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing layout-sanitize test**

In `app/components/dock/dock.test.ts` (inside the `describe("layout persistence")` block; `LAYOUT_STORAGE_KEY` and `loadLayout` are already imported):

Fixture against the **real** dockview-react 8.11.1 serialization shape (`{grid: branch tree, panels: Record<panelId, ...>}` — there is no `content` array; verified against node_modules during execution, see ledger ruling):

```ts
it("drops a stale chat panel from a saved layout", () => {
  const store = new Map<string, string>([
    [
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        grid: {
          root: { type: "branch", data: [{ type: "leaf", data: { id: "g1", views: ["chat", "layers"] } }] },
        },
        panels: {
          chat: { id: "chat", component: "chat", title: "Chat" },
          layers: { id: "layers", component: "layers", title: "Layers" },
        },
      }),
    ],
  ]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: () => {} });
  const layout = loadLayout() as {
    grid?: { root?: { data?: Array<{ data?: { views?: string[] } }> } };
    panels?: Record<string, { id: string }>;
  } | null;
  expect(layout?.panels?.chat).toBeUndefined();
  expect(layout?.panels?.layers?.id).toBe("layers");
  expect(layout?.grid?.root?.data?.[0]?.data?.views).toEqual(["layers"]);
  vi.unstubAllGlobals();
});
```

The cast is needed because the stub shape isn't a full `SerializedDockview`; adjust if dockview's types complain.

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run app/components/dock/dock.test.ts`
Expected: FAIL — `loadLayout` returns both panels.

- [ ] **Step 7: Sanitize in `loadLayout` (`app/components/dock/persistence.ts`)**

After `JSON.parse`, before returning, against the real shape: delete the `"chat"` key from the `panels` record, and remove `"chat"` from every grid leaf's `views` array. If a leaf ends up with no views, drop it when the branch structure allows; otherwise leave it — dockview's `fromJSON` tolerates views/panels referenced but missing, and an empty group is acceptable. Skip `floatingGroups` (chat was never placed there by default). Keep the existing try/catch returning `null` on corrupt JSON. Treat the parsed value as loosely typed (`as unknown as ...`) if the dockview types don't line up.

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run app/components/dock/dock.test.ts`
Expected: PASS (the existing layout tests still pass — `DEFAULT_LAYOUT` still contains chat at this point).

- [ ] **Step 9: Remove the chat feature**

- Delete `app/components/chat/ChatPanel.tsx`.
- `app/components/dock/defaultPanels.ts`: delete the chat step object from `DEFAULT_LAYOUT` (the `{ kind: "panel", options: { id: "chat", ... } }` entry).
- `app/components/dock/DockLayout.tsx`: delete the `ChatPanel` import and the `chat: ChatPanel` entry in `PANEL_COMPONENTS`.
- `app/components/dock/dock.test.ts`: remove `{ kind: "panel", id: "chat" }` from the expected log in the "applies the default layout in order" test, and delete the `panelOptions("chat")?.position` assertion in the "places tools left of the canvas" test.
- `app/engine/schema.ts`: delete the now-unused `ChatMessage` interface (grep confirms ChatPanel was its only importer).

- [ ] **Step 10: Wire `removeChat` into the synced hook (`app/context/YContext.tsx`)**

Line 44 currently reads `const onSynced = () => ensureSchema(provider.document);`. Replace with a block that also calls `removeChat(provider.document)` (order doesn't matter — both are idempotent and transactional). Add `removeChat` to the existing `~/engine/schema` import on line 4.

- [ ] **Step 11: Verify everything**

Run: `npm run typecheck && npm test`
Expected: typecheck clean; all tests pass (114 minus any removed chat assertions, plus 3 new).

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "feat: remove chat feature with one-time doc cleanup"
```

---

### Task 2: GridFS storage for oversized pieces

**Files:**
- Modify: `database/schema.ts` (add `yDocStorage` marker)
- Modify: `server/persistence.ts` (GridFS helpers; remove the refuse-oversized logic)
- Modify: `server/app.ts` (store/fetch hook wiring)
- Modify: `server/persistence.test.ts` (replace the refusal test, add `isOversized` tests)
- Modify: `docs/SMOKE-TEST.md` (GridFS + chat cleanup items)

**Interfaces:**
- Consumes: nothing (independent of Task 1).
- Produces: `isOversized(state: Uint8Array): boolean`, `storeGridFS(documentName: string, state: Uint8Array): Promise<void>`, `readGridFS(documentName: string): Promise<Buffer>` from `server/persistence.ts` (used by `server/app.ts`); `Piece.yDocStorage: "gridfs" | null` from `database/schema.ts`.

- [ ] **Step 1: Add the marker field to `database/schema.ts`**

Inside the `pieceSchema` fields, next to `yDoc`:

```ts
yDocStorage: {
  type: String,
  enum: ["gridfs"],
  default: null,
},
```

- [ ] **Step 2: Write the failing tests in `server/persistence.test.ts`**

Delete the test `"refuses states over the MongoDB limit without throwing"` (that behavior is gone — oversized states are now storable). Add:

```ts
describe("isOversized", () => {
  it("is false at exactly the limit and true above it", () => {
    expect(isOversized(new Uint8Array(14 * 1024 * 1024))).toBe(false);
    expect(isOversized(new Uint8Array(14 * 1024 * 1024 + 1))).toBe(true);
  });
});

it("stores oversized states instead of refusing them", async () => {
  const write = vi.fn();
  const queue = new Map<string, Promise<unknown>>();
  await storePiece("piece-1", new Uint8Array(15 * 1024 * 1024), write, queue);
  expect(write).toHaveBeenCalledTimes(1);
});
```

Add `isOversized` to the import from `./persistence`.

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run server/persistence.test.ts`
Expected: FAIL — `isOversized` is not exported; the oversized store test fails because `storePiece` still refuses.

- [ ] **Step 4: Implement the persistence changes in `server/persistence.ts`**

- Export `isOversized(state: Uint8Array): boolean { return state.byteLength > MAX_STORE_BYTES; }` (keep `MAX_STORE_BYTES = 14 * 1024 * 1024`).
- Remove the size check + `console.error` refusal block from `storePiece` — every state now goes through the queue. Keep the never-throws wrapper and the per-document `writeQueue` serialization exactly as they are.
- Add GridFS helpers (all run inside `DatabaseContext.run` from the caller — they get the connection via `database()` from `database/context`):

```ts
const BUCKET_NAME = "ydocs";

function bucket() {
  return new GridFSBucket(database().db, { bucketName: BUCKET_NAME });
}

/** Uploads the buffer, replacing any previous file, then marks the piece.
 *  Upload BEFORE the marker: a marker pointing at a missing file makes the piece unreadable. */
export async function storeGridFS(documentName: string, state: Uint8Array): Promise<void> {
  const gfs = bucket();
  await gfs.drop(documentName);
  await new Promise<void>((resolve, reject) => {
    const stream = gfs.openUploadStream(documentName);
    stream.on("error", reject);
    stream.on("finish", () => resolve());
    stream.end(Buffer.from(state));
  });
  await piece.update(documentName, { yDoc: null, yDocStorage: "gridfs" });
}

/** Downloads the buffer. Throws on any error — never resolves to something fetchable-as-null. */
export async function readGridFS(documentName: string): Promise<Buffer> {
  const gfs = bucket();
  return await new Promise<Buffer>((resolve, reject) => {
    const stream = gfs.openDownloadStream(documentName);
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("finish", () => resolve(Buffer.concat(chunks)));
  });
}
```

`GridFSBucket` import: try `import { GridFSBucket } from "mongoose"` first; if mongoose's types don't expose it, fall back to `import { GridFSBucket } from "mongodb"` (a hoisted transitive dep of mongoose — note the shortcut in a comment). `database().db` is the underlying Mongo driver Database; if Mongoose 8 doesn't type it that way, use `(database() as unknown as { db: Parameters<typeof GridFSBucket>[0] }).db` and note it.

`piece` comes from `database/services/Piece` (default export, same as `server/app.ts` uses). Import it at the top of `persistence.ts`.

**Mongoose null caveat:** if `piece.update(documentName, { yDoc: null, ... })` fails validation (Buffer field), use `yDoc: Buffer.alloc(0)` instead — the marker, not the empty buffer, is what fetch checks. Verify with `npm run typecheck` plus a quick manual store in the smoke pass.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run server/persistence.test.ts`
Expected: PASS (queue serialization + never-throws tests unchanged and still green).

- [ ] **Step 6: Wire the hooks in `server/app.ts`**

Store hook — branch on size inside the existing `DatabaseContext.run` callback so the GridFS upload stays inside `storePiece`'s queue:

```ts
store: async ({ documentName, state }) => {
  await storePiece(
    documentName,
    state,
    () =>
      DatabaseContext.run(client, () =>
        isOversized(state)
          ? storeGridFS(documentName, state)
          : piece.update(documentName, { yDoc: state, yDocStorage: null }),
      ),
    writeQueue,
  );
},
```

(The field-write branch clears a stale `"gridfs"` marker in case a piece ever shrinks below the threshold — rare, one line.)

Fetch hook — after `piece.read`, before the `yDoc.length === 0` check:

```ts
if (doc.yDocStorage === "gridfs") return readGridFS(documentName);
```

`readGridFS` throws on error, which propagates out of fetch — correct per the constraint. Add `isOversized`, `storeGridFS`, `readGridFS` to the `./persistence` import.

- [ ] **Step 7: Verify everything**

Run: `npm run typecheck && npm test`
Expected: typecheck clean; all tests pass.

- [ ] **Step 8: Add smoke items to `docs/SMOKE-TEST.md`**

Under a new `## GridFS storage checklist` section:

- Draw a stroke on a fresh piece, restart the dev server, reload — art persists (field-write path unchanged).
- Chat is gone: open an old piece that had chat messages — no chat panel, and the piece still loads and draws (cleanup ran).
- Oversized piece: temporarily set `MAX_STORE_BYTES` to a small value (e.g. `1 * 1024 * 1024`) in `server/persistence.ts`, draw until the piece exceeds it, check the Mongo `ydocs` bucket has the file and the Piece doc has `yDocStorage: "gridfs"` with `yDoc` null; restart the server and reload the piece in a fresh browser — art renders. Restore the constant.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: store oversized pieces in GridFS instead of dropping them"
```
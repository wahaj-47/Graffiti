# components state (from code review a98f480..33d5c4a)

## New in Phase 3 (untested headlessly — browser gate only)
- `comments/CommentOverlay.tsx` — `comments` YMap (additive, no migration). Pin click opens card; textarea
  transacts per keystroke (captureTimeout 100 merges undo entries). Placing mode is a full-screen capture
  div, not a Tool.
- `details/DetailsPanel.tsx` Presets — `presets` YMap; apply rebuilds tool instance via registry Engine.

## Important
- [FIXED] **I8 `references/ReferenceOverlay.tsx`** — `update()` delete+insert not wrapped in `doc.transact` ⇒
  each drag move floods the undo stack; drag loop uses stale `reference.x` between renders ⇒ jitter.
  Fix: wrap update in `doc.transact(..., doc.clientID)`.

## Minor
- [FIXED] **M12 `topbar/TopBar.tsx`** — `title` state initialized once from meta; remote renames don't update
  the input.
- [FIXED] **M14 `chat/ChatPanel.tsx`** — chat feature removed; orphaned chat arrays deleted client-side by `removeChat` (`engine/schema.ts`).

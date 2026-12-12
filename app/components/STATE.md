# components state (from code review a98f480..33d5c4a)

## Important
- [FIXED] **I8 `references/ReferenceOverlay.tsx`** — `update()` delete+insert not wrapped in `doc.transact` ⇒
  each drag move floods the undo stack; drag loop uses stale `reference.x` between renders ⇒ jitter.
  Fix: wrap update in `doc.transact(..., doc.clientID)`.

## Minor
- [FIXED] **M12 `topbar/TopBar.tsx`** — `title` state initialized once from meta; remote renames don't update
  the input.
- [OPEN] **M14 `chat/ChatPanel.tsx`** — chat array unbounded, no GC (same as strokes; documented in docs).

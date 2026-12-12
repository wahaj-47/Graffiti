# engine state (from code review a98f480..33d5c4a)

## Fixed by tests
- [FIXED] **`schema.ts` `migrateLegacy` crash on real legacy docs** — `legacy.get(i)` returns a plain
  array in real v1 docs (Yjs keeps nested plain arrays as-is); `src.toArray()` threw ⇒ `ensureSchema`
  crashed at sync for every legacy doc. Found by `schema.test.ts`; handles plain arrays + YArray.

## Important
- [FIXED] **I6 `tools/ShapeTool.ts` `onPointerTap` no-op** — tap fires after `onPointerUp` (which runs
  `endTransaction`, nulling `this.stroke`); `this.transact([...])` early-returns ⇒ tapping a shape tool
  creates nothing. Fix: begin+transact+end explicitly, or drop the handler.

## Minor
- [FIXED] **M10 `tools/Rect.ts`** — `const size = shift ? Math.max(w, h) : 0` dead 0 branch; simplify.
- [OPEN] **M11 `schema.ts` `nextOrder`** — O(n) scan over all strokes per stroke commit. Fine for portfolio;
  profile before 10k-stroke targets. Consider max-order cache.
- [OPEN] **M13 `brush/painter.ts`** — `RenderFn = (options: any) => void`, `PaintFn config: any` loose typing
  at the Pixi seam. Tighten if Pixi exposes a public render-options type.

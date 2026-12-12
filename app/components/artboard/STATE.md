# artboard state (from code review a98f480..33d5c4a)

## Critical
- [FIXED] **C1 `LayerRenderer.tsx` `committed` dead memo** — deps `[strokes, layerId]` are stable Yjs identities
  (`useYMap` memoizes `doc.getMap`), memo computes once (empty) ⇒ strokes never raster onto the layer texture.
  Fix: compute `committed` per render (deep-observe already re-renders).
- [FIXED] **C2 `LayerRenderer.tsx` `live` memo, same bug** — in-progress strokes never render live.
  Fix: compute per render.

## Important
- [FIXED] **I7 `LayerRenderer.tsx:23-29` RenderTexture leak** — rt/scratch not destroyed on unmount / width-height change.
  Fix: `rt.destroy(true)` in the textures effect cleanup.
- [LIKELY OK] **I9 `LiveStroke.tsx` live erase preview** — `blendMode:"erase"` on a Graphics inside the layer container
  erases the container backing, not the committed rt sprite. Preview won't match committed result. Raster path is
  correct; cosmetic only. Deeper fix: composite live eraser into a scratch rt before blending.

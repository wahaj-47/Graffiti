# context state (from code review a98f480..33d5c4a)

## Critical
- [FIXED] **C3 `LayerContext.tsx` `ids` dead memo** — `useMemo(..., [layerOrder])` with stable YArray identity ⇒
  layer list frozen at first render; add/reorder/delete invisible, `sampleColor` iterates stale ids,
  active-layer fallback broken. Fix: compute `ids` per render.
- [FIXED] **C4 `ToolContext.tsx` ctx staleness** — `ctx` rebuilt every render; tool instances capture `ctx` at
  construction. After layer switch, `this.ctx.getLayerId()` returns the creation-time active layer ⇒ strokes
  commit to the wrong layer. Fix: stable ctx object backed by refs (`layersRef.current`).

## Important
- [FIXED] **I5 SSR crash risk** — `PresenceContext.tsx` `loadIdentity` and `useDraggable` `loadPosition` run
  `localStorage` in `useState` initializers; piece route is SSR-rendered ⇒ `ReferenceError` on server.
  Guarded with `canUseDOM` in Canvas.tsx; PresenceContext localStorage guarded with typeof. SSR proof: prod build, PORT=3999, curl / and /piece/:id → both 200.
  Also `Canvas.tsx` `window.innerWidth` (pre-existing gotcha, same guard).

## Convention (systemic)
- Never `useMemo` keyed on a Yjs type instance — the identity never changes, memo is dead.
  Compute per render, or key the memo on the redraw counter.

# Magma Clone — Target Spec, Gap Analysis, Roadmap

Goal: build a clone of **Magma** (https://magma.com; formerly Aggie.io) — a browser-based,
real-time collaborative painting platform. This doc defines the target product, maps it against the
current codebase, and proposes a phased build order with concrete implementation notes for agents.

## 1. What Magma is (product reference)

Source: magma.com marketing + help center (researched 2026). Core pillars:

1. **Real-time collaboration** — open a canvas, share a link, up to ~30–50 artists drawing on the
   same canvas simultaneously. Presence: live cursors with usernames/avatars. Built-in chat; voice
   and video calls for studios ("Art Jams" = public hosted sessions; "Shared Canvas" = private link).
2. **Painting tools that feel like paint** — pen pressure + tilt from tablets/stylus; brush
   stabilizer (smoothing); built-in brush sets; blending brushes; layers (drawing layers, ownership
   markers per user, context menu per layer); reference image import (images/PDF, draggable,
   resizable, opacity); PSD export; canvas resize.
3. **Workflow/UX** — editor UI panels: toolbar, layer panel, brush settings, sequence bar (animation
   frames), feedback tools (comments on canvas), pitch mode. No install, share-by-URL.

## 2. Feature inventory → gap analysis vs. current Graffiti

Legend: ✅ done · 🟡 partial · ❌ missing

| Feature | Status | Notes / where it lives |
|---|---|---|
| Create piece (title → URL) | ✅ | `app/routes/_index.tsx` |
| Shareable canvas by URL | ✅ | `/piece/:id`, Hocuspocus name = piece id |
| Real-time multi-user sync | ✅ | Hocuspocus + yjs; whole-doc Buffer persistence |
| Infinite pan/zoom canvas | ✅ | `pixi-viewport` (Space-drag, wheel, pinch, decelerate) |
| Freehand stroke tool | 🟡 | PaintBrush works but no smoothing/pressure; raw `lineTo` per event |
| Eraser | 🟡 | `blendMode:"erase"` is fragile (breaks with layer RenderTextures) |
| Stroke styling (color, radius) | ✅ | GProperty → DetailsPanel auto-UI |
| Per-client undo/redo | ✅ | UndoManager, local origins only |
| **Layers** | ❌ | Single flat `Layer` Container; no layer model, panel, or per-layer RenderTexture |
| **Brush engine** (pressure, tilt, stabilizer, tip shapes, blending) | ❌ | Current renderer is `GraphicsPath.stroke()` — vector-ish, no texture stamps, no `e.pressure`/`e.global` velocity data used |
| Brush presets/sets | ❌ | Only PaintBrush + Eraser |
| **Presence: cursors + usernames** | ❌ | No awareness UI. Hocuspocus exposes awareness; `@hocuspocus/provider` has `getAwareness()`/`on('awarenessUpdate')`. Add a `presence` Y.Map or use awareness states (meta/cursor per clientID) |
| Chat | ❌ | None. Options: Hocuspocus awareness ephemeral messages, or a simple WS channel, or yjs-backed message array |
| Voice/video | ❌ | Out of scope initially; would need LiveKit/Daily SDK |
| Reference images (import, drag, opacity) | ❌ | None |
| Shapes / lines / text / fill tools | ❌ | Tool framework supports adding them (see §4 recipe); `circle` instruction already emitted on tap but renderers stroke paths only |
| Selection / transform / move strokes | ❌ | None |
| Canvas resize / fixed-size canvases | ❌ | Infinite-canvas model; Magma default is a fixed artboard |
| Image upload / assets | ❌ | Would need object storage (S3/R2) + URL refs in Yjs |
| PSD export | ❌ | Heavy; later phase. Export to PNG at least |
| Comments/feedback on canvas | ❌ | Later phase; natural fit for Yjs (map of comment anchors) |
| Sequence bar (animation) | ❌ | Long-term; Magma-specific |
| Auth / user accounts | ❌ | None; usernames can start as "pick a name + color" local identity |
| Persistence of drag position of DetailsPanel | 🟡 | `useDraggable` is in-memory only despite commit message |

## 3. Architectural decisions to make early

These affect the Yjs document schema, so **decide before building features on top**.

### D1. Document schema v2 (layers)

Current: `history: Y.Array<ToolConfig>`, `instructions: Y.Array<Y.Array<...>>`. Flat, index-based.
Recommended v2 sketch:

```
Y.Map "pieces" (or top-level keys):
  "meta":        { title, width, height, background, schemaVersion: 2 }
  "layers":      Y.Map<layerId, { name, order, visible, opacity, blendMode, owner? }>
  "layerOrder":  Y.Array<layerId>
  "strokes":     Y.Map<strokeId, { layerId, config, ... }>   // or keep Y.Array per layer
  "layer:<id>":  Y.Array<PathInstruction> (per-layer stroke/geometry stream)
  "presence":    (optional, or use Hocuspocus awareness) clientID → { name, color, cursor:{x,y}, drawing:bool }
  "chat":        Y.Array<{ clientId, name, text, ts }>
```

Requirements to preserve: **backward compatibility** — write a one-time migrator that detects
`schemaVersion` absent + legacy `history` array and folds it into the new shape on first load
(client-side, single-writer via a lock/origin convention, or server-side in the Hocuspocus
`onLoad`/fetch path). Undo semantics with `trackedOrigins = {clientID}` keep working if each
stroke is still one transaction.

### D2. Raster vs vector rendering

Magma is fundamentally **raster painting** (pressure, blending, erasure against pixels). Pixi
`Graphics.stroke` cannot do pressure-varying width or paint blending. Plan:

- Per layer: an offscreen `RenderTexture` (already `extend`-ed in `Artboard.tsx` — groundwork is
  there). Committed strokes draw onto the layer texture; the live/in-progress stroke draws on top
  in a normal display object.
- Sync still via Yjs instructions (remote clients replay them onto their own texture). Replay must
  be **idempotent & ordered** — Yjs update order per array is causal, so replaying
  `layer:<id>` array appends onto a fresh texture converges.
- Eraser becomes a raster operation (destination-out brush) — fixes the current blendMode fragility.
- For MVP you can keep vector `Graphics` for the paint brush and only switch to texture-painting for
  brushes that need it, but decide explicitly.

### D3. Presence & identity

- Use **Hocuspocus awareness** (ephemeral) for cursors/selection: `provider.awareness.setLocalStateField(...)`,
  listen to `update` events. No persistence needed.
- Username/color: generate on load, store in `localStorage`, allow rename; broadcast via awareness
  (not Yjs) to avoid write amplification.
- Chat messages are persistent → Yjs `chat` array (simple, conflict-free, gets history for free).

### D4. Large-doc strategy (later, but design for it now)

Whole-doc Buffer persistence is fine for sketch-scale. When canvases grow (thousands of strokes,
images), consider: storing images out-of-band (S3 keys in Yjs), compaction/GC of instruction
arrays, and splitting persistence per layer. Don't build this now; don't block on it.

## 4. Recipes for the most common agent tasks

### Add a new tool (e.g. Line, Rect, Fill/Bucket, Eyedropper)

1. **Engine** `app/engine/tools/<Tool>.ts`: extend `Tool<Config>` (or `Brush<Config>` for
   pen-like tools). Give it `id`, implement pointer handlers, emit data via `transact()`. Decorate
   tunable settings with `@GProperty({ type: "number"|"color", label })` — the DetailsPanel picks
   them up automatically.
2. **Types**: config interface `extends ToolConfig` with `readonly id: "..."`.
3. **UI** `app/components/tool/<Tool>.tsx`: export a `ToolDefinition<Config>` — `Renderer` reads
   from Yjs and draws (mirror `PaintBrush.tsx`), `Icon` from lucide, `shortcut` single lowercase key,
   `defaultConfig`, `Engine`.
4. **Register**: add to `app/components/tool/index.ts`, add `id → Renderer` to the `registry` in
   `app/components/artboard/Artboard.tsx`, add `<ToolButton tool={X}/>` in
   `app/components/toolbar/Toolbar.tsx`.
5. If the tool needs canvas-local events disabled (e.g. modal dialogs), follow the Artboard
   `eventMode` pattern.

### Add a layer panel

- Data: adopt D1 schema. UI: new `app/components/layers/LayerPanel.tsx` (shadcn list + drag reorder
  — note shadcn `select`/`popover`/`toggle-group` already vendored in `app/components/ui/`).
- Rendering: `Artboard` sorts `layerOrder`, renders one `RenderTexture`-backed sprite per visible
  layer; routing strokes to the active layer means `beginTransaction` records `layerId` in the
  stroke config (or pushes to `layer:<id>` array).
- State: active layer belongs in a context next to `ToolContext` (it's session state, not doc state).

### Add live cursors

- In `YProvider` (or a new `PresenceContext`): on pointer move over the Artboard, throttle ~30–50ms
  and `provider.awareness.setLocalStateField("cursor", {x, y, name, color})`; render remote cursors
  as DOM overlay (simplest — absolute-positioned divs fed by `useSyncExternalStore` on awareness
  `update`) or as pixi sprites inside the Viewport (needs screen↔world transform; DOM overlay
  avoids it).
- Cleanup on `disconnect`/unmount.

### Add chat

- `useYArray("chat", "deep")`; append `{ clientId, name, text, ts: Date.now() }` on submit;
  auto-scroll list. Floating panel bottom-left; reuse `useDraggable` if you fix its persistence.

### Add pen pressure / stabilizer (brush engine work)

- `FederatedPointerEvent` carries `pressure` (0–1, 0.5 for mouse) and Pixi v8 global
  `e.global` movement data. Thread `pressure` into the emitted instruction data (extend the
  instruction payload — schema change! store per-point `[x, y, p]`).
- Stabilizer: exponential smoothing of input points before emitting:
  `p = p_prev + (1 - s) * (p_new - p_prev)` where `s ∈ [0,1]` from a "Smoothing" GProperty.
- Width mapping: `radius * curve(pressure)`; rendering then requires texture-stamp brushes (D2) or
  variable-width ribbon geometry.

## 5. Phased roadmap

**Phase 0 — Stabilize the base (before features)** — DONE except credential rotation
- [x] Fix `useObserve` (deps array + missing `break`).
- [x] Deduplicate PaintBrush/Eraser stroke logic (`StrokeTool` + `RadiusTool`/`Brush`).
- [ ] Rotate the leaked Mongo credential (Atlas console); confirm `.env` hygiene.
- [x] Smoke test plan → `docs/SMOKE-TEST.md`.
- [x] Decide D1 (schema v2) and write the migration (`app/engine/schema.ts` `ensureSchema`).
- [x] Decide D2: raster painting via per-layer RenderTextures on Pixi 8.13 (D2 is done below).

**Phase 1 — Drawing feel** — DONE (artboard-mode split deferred)
- [x] Brush engine v1: pressure support, stabilizer, pressure→radius curve; per-point payload
      (`{a:"p",x,y,p}` + `widthFor` ribbon in `app/engine/brush/geometry.ts`).
- [x] More tools: line (shift-constrain), rectangle (shift=square), ellipse, eyedropper; fills deferred.
- [x] Undo UX: undo/redo indicator in TopBar (`canUndo()`/`canRedo()`); shortcuts ignored while
      typing in inputs (`useKeys` typing guard).
- [ ] Canvas: fixed-size artboard option alongside infinite mode (meta width/height exist; single
      mode today).

**Phase 2 — Collaboration**
- [ ] Presence: awareness-based cursors + usernames + colors; "N online" indicator.
- [ ] Layer panel + per-layer RenderTexture rendering (D2); layer create/rename/delete/reorder/
      visibility/opacity; eraser as raster op.
- [ ] Chat panel (Yjs-backed).
- [ ] Reference images: upload → S3/R2 (or data-URL for MVP) → URL in Yjs; draggable/resizable/
      opacity overlay layer.

**Phase 3 — Magma parity extras**
- [ ] Export PNG (and PSD via `ag-psd` for MVP layers).
- [x] Comments/feedback pins anchored to world coordinates (Yjs map) — `CommentOverlay.tsx`, `comments` map.
- [x] Brush presets UI (save/load named configs) — `Presets` section in DetailsPanel, `presets` map.
      URL/import sharing not implemented.
- [x] Canvas resize (TopBar “Canvas”, clamped 64–4096; textures rebuild via painted-reset).
      Artboard presets not implemented.
- [ ] Auth (optional): lightweight magic-link or anonymous identity upgrade path.
- [ ] Voice/video (LiveKit) — only if the product goal demands it.

**Phase 4 — Scale**
- [ ] Instruction compaction/GC; per-layer persistence; image out-of-band storage; load
      performance profiling on 10k+ strokes.

## 6. Definition of "done" for a Magma-like MVP

A user can: open the site → create a canvas → get a shareable URL → two+ people draw with
pressure-sensitive brushes on shared layers with visible cursors and a chat box → reload restores
everything → export PNG. Everything in Phases 0–2 above.

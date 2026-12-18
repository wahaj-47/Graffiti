# View Tools — Rotate, H-Flip, Pixel Pencil (Design)

Feature #1 of the agreed drawing-tools order (Magma parity, minus the text tool).
Order: (1) this, (2) lasso fill + gradient, (3) selection + move, (4) pixel ops
(blend/liquify/curves/blur), (5) clipboard. One design doc per feature.

## Intent and why

Close the first tranche of Graffiti's drawing-tool gap against Magma: rotate the
view, flip the view horizontally to check proportions, and a Pixel Pencil for
pixel art. These are view-transform and tool additions that do not touch the Yjs
document shape — the lowest-risk part of the roadmap, deliberately done first.

Target interactions are Magma's documented ones: Rotate tool `R` (select it, or
hold R and drag to rotate the whole canvas), flip `H`, Pixel Pencil `N`.

## Goals

- Rotate the viewport by dragging with a Rotate tool, and by holding `R` while
  dragging (Magma parity interaction).
- Toggle a horizontal view mirror with `H`. View-only: strokes drawn while
  flipped record correct world geometry.
- Pixel Pencil tool (`N`): square hard tip, stroke points snapped to a
  1-world-unit grid; strokes carry a `pixel: true` config flag.
- No dead pointer zones at the screen corners while the view is rotated.
- Engine stays free of React/DOM/Pixi imports; no Yjs doc-shape change; no new
  dependencies; no renderer recreation.

## Non-goals

- Pixelation / anti-aliasing-off toggle for arbitrary brushes. Pixi 8's
  antialias is a GL context attribute fixed at renderer creation and cannot be
  toggled at runtime; true AA-off needs renderer recreation or a low-res
  render-texture pipeline. Deferred to the brush full-mode work (gap #11 in the
  feature survey) with this reason recorded.
- Rotating an object / selection (Magma's separate "Rotating an object" guide) —
  needs the selection feature (#3).
- Vertical flip, per-layer flip, rotation snap/reset UI.
- Undo for view state: rotation and flip are view state, not document state;
  Magma does not undo them either. Pixel strokes undo as normal strokes.

## Anti-goals

- No renderer recreation or low-res render-texture pipeline.
- No pixi-viewport version bump: v7.1.0 (latest) ships no Rotate/Mirror plugin
  either (verified via `npm pack --dry-run` file listing), and neither is needed.
- No change to the undo/transaction protocol.

## Constraints (verified in code)

- pixi-viewport's Drag plugin converts screen deltas to parent-local space
  before applying them to viewport `x`/`y` (bundled source), so dragging follows
  the pointer correctly even while the viewport is rotated; wheel/pinch zoom
  composes with rotation.
- Pointer→world conversion goes through pixi's transform chain
  (`Tool.getLocalPosition(e.target)`, `app/engine/tools/Tool.ts:99-103`), so
  drawing while rotated or flipped records correct world geometry.
- `onMovedEnd` (`app/components/canvas/Canvas.tsx`) assigns the viewport's
  world-space `hitArea` rect to the artboard; that equivalence only holds while
  the artboard's local space equals world space. Rotation is therefore applied
  to the **viewport** (not the artboard), preserving the equivalence; the
  artboard flip must mirror the rect at assignment.
- `ToolRunContext` (`app/types.ts:15-27`) is the engine→renderer injection
  point (the `readInkMask` pattern); the Rotate tool gets viewport access the
  same way.
- Strokes are stored as point lists (`{ a: "p", x, y, p }`,
  `StrokeTool.ts:80-94`) and rendering is derived (`paintPoints`,
  `app/engine/brush/geometry.ts:39`) — so pixel mode is a render-side concern
  and a `pixel` config key is additive (no migration).
- Pixi 8 antialias appears only in Application/renderer options and filters —
  confirming the GL-context limitation above.
- House patterns to preserve: space-key→pan via `eventMode` switching; Tool
  statics (`isPointerDown`/`isPointerOver`); `useKeyPress` lowercase combos;
  Prettier printWidth 120; `verbatimModuleSyntax` (`import type`).

## Approaches

The human partner handed over the how ("Magma parity") and approved the
proposal below in conversation; the rejected alternatives are recorded here.

1. **Rotate as a native viewport property + a RotateTool that gets viewport
   access through `ToolRunContext`** — chosen. `Container.rotation` is native;
   no plugin exists or is needed. Rotating the viewport (not the artboard)
   preserves the `viewport.hitArea` → artboard hitArea equivalence. Hold-`R`
   mirrors the existing space-to-pan pattern. Trade-off: `ToolRunContext` grows
   a viewport-access member — same injection pattern as `readInkMask`.
2. **Upgrade pixi-viewport for Rotate/Mirror plugins** — rejected: v7.1.0 ships
   neither plugin (file listing verified).
3. **Rotate the artboard instead of the viewport** — rejected: breaks the
   hitArea equivalence (the AGENTS.md infinite-canvas pattern).
4. **H-flip via `artboard.scale.x = -1`** — chosen. Mirroring the viewport
   would invert pan/drag semantics; the artboard flip keeps the viewport
   untouched. Cost: the hitArea rect must be mirrored at assignment
   (`onMovedEnd` and on toggle).
5. **Pixel Pencil as its own ToolDefinition + Engine subclass of `Brush`, with
   a `pixel` config flag and a `paintPoints` branch** — chosen over a
   PaintBrush config variant: Magma has a separate tool with its own shortcut
   (`N`), and registry dispatch is the documented extension point. Trade-off:
   antialiasing still softens square edges slightly — accepted; see non-goals.

## Decided how-parts (calls made here, approved in conversation)

- Rotate about the viewport center (the visible center).
- Hold-`R` activates Rotate; on release the previous tool is restored (house
  pattern, mirrors space-to-pan). The toolbar also exposes Rotate as a
  selectable tool (Magma: "Select your rotate tool or hold down R").
- Shortcuts: `R` rotate, `H` flip, `N` Pixel Pencil — Magma's documented
  defaults.
- Pixel grid: 1-world-unit cells; snap point centers to the nearest cell
  center; square stamp side = 2×radius (the radius knob stays the brush's;
  integer radii keep stamps grid-aligned).

## Builder-check resolutions (calls made here, minor pile)

The design was reviewed by a fresh builder-check subagent before this revision;
its three minor questions were settled here, its one theirs-question is the open
item below.

- **Rotated-view dead pointer zones** (verified in installed pixi-viewport
  6.0.3: `update()` reassigns an axis-aligned `hitArea` every frame, so once
  `rotation ≠ 0` the visible screen corners fall outside it): **fixed, not
  accepted** — parity means Magma has no dead corners. When `rotation ≠ 0`,
  the viewport's hitArea is enlarged to the axis-aligned bounding box of the
  inverse-rotated screen rect; the rotation-apply path owns the recompute
  (alongside the existing `onMovedEnd` hitArea sync).
- **Tap-R vs hold-R** (one key, two behaviors): keydown records the previous
  tool and enters rotate mode; on keyup after an actual rotate drag (pointer
  moved past a small threshold), the previous tool is restored **only if the
  active tool is still Rotate** (a tool clicked mid-hold wins, no clobber);
  a bare tap leaves Rotate persistently selected (Magma parity: "select your
  rotate tool or hold down R").
- **PixelPencil exposed properties** (extends `Brush`, which auto-exposes
  color/radius/opacity/smoothing): expose color + radius + opacity; **suppress
  smoothing** — grid snapping plus smoothing reintroduces sub-cell jitter.
  Integer radii are enforced engine-side (rounded at stroke start); the knob
  steps by 1 if `@GProperty` supports it. The suppression mechanism (getter
  override vs panel filter) is the builder's call.

## Open (theirs)

- **`R` collides with the Rect tool's existing shortcut** (`Rect.tsx:10`).
  Magma parity wants Rotate = R; pressing `r` today selects Rect. Resolution
  pending a human decision: which tool yields the key (or whether Rotate keeps
  R and Rect moves).

## Left to the builder

- Exact shape of the viewport access added to `ToolRunContext` (callback vs
  object) and where the angle math lives (a pure helper in `app/engine/` is
  preferred — unit-testable headlessly).
- The mirrored hitArea rect computation and where each assignment site lives
  (`onMovedEnd` + the flip toggle handler).
- RotateTool pointer lifecycle details (start angle on down; move sets
  rotation = start + Δangle; `pointerUpOutside` handled like other tools).
- Cursor for the Rotate tool (CSS keyword vs the existing "ring").
- Test plan: angle math, pixel snap/square geometry, and flip-rect math are
  pure logic and belong in headless engine tests; tool lifecycle tests follow
  the existing StrokeTool test pattern.
# View Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Magma-parity view tools: a Rotate tool (`R`, tap-select or hold-R drag-rotate), horizontal flip (`H`), and a grid-snapped Pixel Pencil (`N`).

**Architecture:** Rotation is native `Container.rotation` on the viewport, driven by a `RotateTool` that reaches the viewport through a new optional `ToolRunContext.view` hook (same injection pattern as `readInkMask`). `H` flips `artboard.scale.x` (view-only; drawing still records world coords via pixi's transform chain). The Pixel Pencil is a `StrokeTool` subclass stamping grid-snapped squares through a new pure `paintPixels` function. All view state is client-side and undo-free; pixel strokes are ordinary strokes with an additive `pixel` config key.

**Tech Stack:** React Router 7, `@pixi/react` 8 / Pixi JS 8.13, pixi-viewport 6.0.3 (unchanged), Yjs, vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-view-tools-design.md`

## Global Constraints

- `app/engine/**` stays free of React/DOM imports; pixi **type-only** imports are allowed (see `Tool.ts`).
- Strict TS with `verbatimModuleSyntax` — `import type` for type-only imports.
- Prettier printWidth 120. No new dependencies; no pixi-viewport upgrade.
- No Yjs doc-shape change: `pixel` is an additive per-stroke config key only.
- Undo/transaction protocol unchanged; rotation and flip are view state — never undoable, never synced.
- Hold-key behavior mirrors space-to-pan (`useKeyPress` 3-arg form: combos, onKeyDown, onKeyUp).
- Registry keys added: `"pixel-pencil"`, `"rotate-tool"`.
- The Drag plugin is gated by `keyToPress: ["Space"]` (verified: `pixi_viewport.js:913`), so left-drag while Rotate is active never pans — no drag-plugin changes anywhere in this plan.

## Review Focus

The five failure modes a reasonable user hits first, each pinned to a test in the owning task:

1. **Jittery tap of `R`** (pointer moves a pixel or two but less than 3°) must still count as a tap — Rotate stays selected. A wrong threshold makes the tool bounce back to the previous one on keyup. → `RotateTool` dragged-threshold test, Task 3.
2. **Drawing while rotated must record unrotated world coordinates** — a wrong transform bakes rotated geometry into the shared document for every collaborator. → transform-chain relies on existing `getLocalPosition`; pinned by smoke item 2 (Task 4) + `RotateTool` angle tests (Task 3).
3. **Drawing while H-flipped must land on the correct world side**, and un-flipping must not move strokes. → `mirroredRect` test (Task 4) + smoke item 3.
4. **Fast pixel strokes must not leave gaps**, and overlapping stamps must not double-darken at opacity < 1. → `paintPixels` interpolation + dedupe tests (Task 1) + smoke item 4.
5. **While rotated, pointer events must reach every visible screen corner** — no dead zones for drawing or space-pan. → hitArea sync in the rotation hook (Task 4) + smoke item 2.

---

### Task 1: Pixel-grid paint engine (`paintPixels`)

**Files:**
- Modify: `app/engine/brush/geometry.ts`
- Test: `app/engine/brush/geometry.test.ts`

**Interfaces:**
- Consumes: existing `StrokePoint` (`{ x, y, p }`), `Instruction` from `~/engine/schema`, `Graphics` type from pixi.
- Produces: `paintPixels(g: Graphics, pts: StrokePoint[], radius: number, color: string): void` — stamps axis-aligned squares of side `2 * radius` centered on snapped cell centers, connecting consecutive points so fast strokes stay contiguous; each cell is stamped at most once. Task 2's `paint` calls this.

Snap rule: cell centers are `(floor(x) + 0.5, floor(y) + 0.5)` (1-world-unit cells). A point is snapped to its cell center before stamping.

- [ ] **Step 1: Write the failing tests**

Extend the existing `stubGraphics()` in `geometry.test.ts` with a rect recorder: `rect: (x: number, y: number, w: number, h: number) => calls.push(\`rect:${x},${y},${w},${h}\`)`. Add a `describe("paintPixels")` with exactly these cases (assertions are the spec):

```ts
// empty stroke → nothing
paintPixels(g, [], 4, "#fff"); expect(calls).toEqual([]);

// single point snaps to its cell center: (0.7, 1.2) → (0.5, 1.5); r=2 → side 4
paintPixels(g, [{ x: 0.7, y: 1.2, p: 1 }], 2, "#fff");
expect(calls).toEqual(["rect:-1.5,-0.5,4,4", "fill"]);

// duplicate points stamp the cell once
paintPixels(g, [{ x: 0.4, y: 0.4, p: 1 }, { x: 0.6, y: 0.6, p: 1 }], 1, "#fff");
// both snap to (0.5, 0.5) → one rect, not two
expect(calls.filter((c) => c.startsWith("rect"))).toHaveLength(1);

// fast horizontal stroke stays contiguous: (0.5,0.5) → (4.5,0.5), r=1 → 5 cells
paintPixels(g, [{ x: 0.5, y: 0.5, p: 1 }, { x: 4.5, y: 0.5, p: 1 }], 1, "#fff");
const rects = calls.filter((c) => c.startsWith("rect"));
expect(rects).toHaveLength(5);
expect(rects[0]).toBe("rect:-0.5,-0.5,2,2");   // center (0.5,0.5), side 2
expect(rects[4]).toBe("rect:3.5,-0.5,2,2");    // center (4.5,0.5)
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/engine/brush/geometry.test.ts`
Expected: FAIL — `paintPixels` is not exported.

- [ ] **Step 3: Implement `paintPixels` in `app/engine/brush/geometry.ts`**

Algorithm (the tests determine the rest): for each point (and each interpolated step between consecutive points), snap to cell center, skip if already stamped (a `Set` keyed by `` `${cx},${cy}` ``), else `g.rect(cx - radius, cy - radius, 2 * radius, 2 * radius)`. Interpolate between consecutive snapped centers: `steps = Math.max(1, Math.ceil(dist / 0.5))`, stamp at each of the `steps - 1` intermediate positions plus the endpoint. Finish with one `g.fill({ color, alpha: 1 })` (alpha 1 — opacity is applied by the compositor, see `painter.ts`). No pressure taper: pixel stamps are square and full-size. One-line comment for why dedupe matters (overlapping stamps would double-blend at opacity < 1).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/engine/brush/geometry.test.ts`
Expected: PASS (all existing `paintPoints` tests still green).

- [ ] **Step 5: Commit**

```bash
git add app/engine/brush/geometry.ts app/engine/brush/geometry.test.ts
git commit -m "feat(engine): pixel-grid stamp painter for pixel-art strokes"
```

---

### Task 2: Pixel Pencil tool

**Files:**
- Create: `app/engine/tools/PixelPencil.ts`
- Create: `app/components/tool/PixelPencil.tsx`
- Modify: `app/components/tool/index.ts` (registry)
- Modify: `app/components/toolbar/Toolbar.tsx`
- Test: `app/engine/tools/PixelPencil.test.ts`

**Interfaces:**
- Consumes: `paintPixels`, `points` from `app/engine/brush/geometry.ts` (Task 1); `StrokeTool`, `StrokeToolConfig` from `./StrokeTool`; `GProperty` from `../decorators/GProperty`; the `ToolDefinition` / `ToolRunContext` contracts in `app/types.ts`.
- Produces: `PixelPencilConfig` (interface), `PixelPencil` (class, `id = "pixel-pencil"`), `paint(g, instructions, config)` function, `PixelPencil` definition (component file), registry key `"pixel-pencil"`.

Design note (deviation from the spec's wording, mechanism mandated by the code): the spec said "extends `Brush`" with smoothing suppressed by override or panel filter. `GProperty` metadata is **own-keyed per class** (`GProperty.ts`: "a class never writes into an inherited one"), so a subclass cannot remove an inherited property from the panel. Instead `PixelPencil` extends `StrokeTool` directly and declares its own GProperties — the same composition `Brush`/`RadiusTool` already use. Smoothing is pinned to `0` in the config (the StrokeTool stabilizer reads `config.smoothing ?? 0`, so 0 = no stabilizer) and has no GProperty, so the panel shows exactly Color, Radius, Opacity.

- [ ] **Step 1: Write the failing test**

Create `app/engine/tools/PixelPencil.test.ts` following the `StrokeTool.test.ts` pattern (fake `ctx`, `ev()` event factory, `firstRecord`/`geom` helpers). Cases:

```ts
// config flows into the stroke record, carrying the pixel flag
const tool = new PixelPencil(doc, { color: "#ff0000", radius: 4, opacity: 1, smoothing: 0, pixel: true }, ctx);
tool.onPointerOver(ev(0, 0));
tool.onPointerDown(ev(0, 0));
const rec = firstRecord(doc);
expect(rec.config.id).toBe("pixel-pencil");
expect(rec.config.pixel).toBe(true);
expect(rec.config.color).toBe("#ff0000");

// radius setter rounds to integers (engine-side enforcement per spec)
tool.radius = 4.7;
expect(tool.getConfig().radius).toBe(4);
tool.radius = 2.2;
expect(tool.getConfig().radius).toBe(2);

// lifecycle: move + release commits, like every StrokeTool
tool.onPointerMove(ev(10, 0));
tool.onPointerUp(ev(10, 0));
expect(firstRecord(doc).done).toBe(true);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/engine/tools/PixelPencil.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the engine class in `app/engine/tools/PixelPencil.ts`**

```ts
export interface PixelPencilConfig extends StrokeToolConfig {
  readonly id: "pixel-pencil";
  color: string;
  readonly pixel: true;
}
```

Class `PixelPencil extends StrokeTool<PixelPencilConfig>` with `id = "pixel-pencil"` and three GProperty accessors mirroring `Brush.ts`/`RadiusTool.ts` style: `color` (type `"color"`), `radius` (type `"number"`, label "Radius", `step: 1`; setter does `this.config.radius = Math.round(value)` then `broadcast()`), `opacity` (type `"range"`, min 0, max 1, step 0.05). No `smoothing` accessor. Export `paint(g: Graphics, instructions: Instruction[], config: PixelPencilConfig): void` calling `paintPixels(g, points(instructions), config.radius, String(config.color))`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/engine/tools/PixelPencil.test.ts`
Expected: PASS.

- [ ] **Step 5: Define, register, and wire the toolbar button**

`app/components/tool/PixelPencil.tsx` (mirror `PaintBrush.tsx`): `id: "pixel-pencil"`, `name: "Pixel Pencil"`, `defaultConfig: { color: "#ffffff", radius: 4, opacity: 1, smoothing: 0, pixel: true }`, `shortcut: "n"`, `Icon: Grid3x3Icon` (lucide-react, verified present), `Engine`, `paint`, `cursor: "crosshair"`.
`app/components/tool/index.ts`: import + export `PixelPencil`, add `"pixel-pencil": PixelPencil` to `registry`.
`app/components/toolbar/Toolbar.tsx`: add `<ToolButton tool={PixelPencil}></ToolButton>` after the Ellipse button (drawing cluster).

- [ ] **Step 6: Typecheck, full test run, commit**

Run: `npm run typecheck && npm test`
Expected: exit 0; all suites green (pixel-pencil definition types check against `ToolDefinition<PixelPencilConfig>`).

```bash
git add app/engine/tools/PixelPencil.ts app/engine/tools/PixelPencil.test.ts app/components/tool/PixelPencil.tsx app/components/tool/index.ts app/components/toolbar/Toolbar.tsx
git commit -m "feat(tools): pixel pencil with grid-snapped square stamps"
```

---

### Task 3: Rotate tool engine (pure transforms + `RotateTool` + definition)

**Files:**
- Create: `app/engine/core/transforms.ts`
- Create: `app/engine/core/transforms.test.ts`
- Create: `app/engine/tools/RotateTool.ts`
- Create: `app/engine/tools/RotateTool.test.ts`
- Modify: `app/types.ts` (add `ViewHooks` + optional `view` on `ToolRunContext`)
- Create: `app/components/tool/Rotate.tsx`
- Modify: `app/components/tool/index.ts` (registry)
- Modify: `app/components/toolbar/Toolbar.tsx`
- Modify: `app/components/tool/Rect.tsx` (shortcut `r` → `u`)

**Interfaces:**
- Consumes: `Tool`, `ToolConfig` from engine; `FederatedPointerEvent` type from pixi.
- Produces (Task 4 consumes these):
  - `app/engine/core/transforms.ts`: `angleDelta(from: number, to: number): number` (wrapped to `[-π, π]`); `boundingBox(points: { x: number; y: number }[]): { x: number; y: number; width: number; height: number }`; `pivotPosition(screenCenter: { x: number; y: number }, scale: number, localCenter: { x: number; y: number }, rotation: number): { x: number; y: number }` — the container position that keeps `localCenter` under `screenCenter` at the given rotation, for the transform `global = position + R(rotation) · (scale · local)`.
  - `app/types.ts`: `ViewHooks { getRotation(): number; setRotation(radians: number): void; getCenter(): { x: number; y: number } }` and `view?: ViewHooks` on `ToolRunContext` (doc comment: set by the canvas after mount; absent headless/SSR; tools must no-op when missing).
  - `RotateTool` with `static dragged = false` (set true once cumulative rotation delta exceeds 0.05 rad; the canvas resets it on `R` keydown) and `paint()` no-op.
  - Definition `Rotate` (component file), registry key `"rotate-tool"`.

- [ ] **Step 1: Write the failing transform tests**

Create `app/engine/core/transforms.test.ts`:

```ts
// angleDelta wraps to [-π, π]
expect(angleDelta(0.1, -0.1)).toBeCloseTo(-0.2, 5);
expect(angleDelta(3.0, -3.0)).toBeCloseTo(2 * Math.PI - 6, 5);   // ≈ 0.283
expect(angleDelta(Math.PI / 2, -Math.PI / 2)).toBe(-Math.PI);

// boundingBox of scattered points
expect(boundingBox([{ x: 1, y: 2 }, { x: 3, y: 0 }, { x: 2, y: 5 }])).toEqual({ x: 1, y: 0, width: 2, height: 5 });

// pivotPosition keeps the local center under the screen center at π/2:
// R(π/2)·(2·(10,20)) = (-40, 20) → position = (100,50) − (−40,20) = (140,30)
expect(pivotPosition({ x: 100, y: 50 }, 2, { x: 10, y: 20 }, Math.PI / 2)).toEqual({ x: 140, y: 30 });
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run app/engine/core/transforms.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `transforms.ts`**

`angleDelta`: `to - from`, wrapped with `while` loops into `[-π, π]`. `boundingBox`: min/max sweep. `pivotPosition`: `x: screenCenter.x - scale * (localCenter.x * cos(rotation) - localCenter.y * sin(rotation))`, `y: screenCenter.y - scale * (localCenter.x * sin(rotation) + localCenter.y * cos(rotation))`.

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run app/engine/core/transforms.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing `RotateTool` test**

Create `app/engine/tools/RotateTool.test.ts` (fake `ctx` extended with `view: { getRotation: () => 0, setRotation: vi.fn(), getCenter: () => ({ x: 0, y: 0 }) }`; `ev(x, y)` from the StrokeTool test pattern — `RotateTool` reads `e.global`, so the helper's `global: { x, y }` is what matters):

```ts
// drag from angle 0 to angle π/2 rotates by π/2 and flags dragged
tool.onPointerDown(ev(10, 0));
tool.onPointerMove(ev(0, 10));
expect(setRotation).toHaveBeenCalledWith(Math.PI / 2);
expect(RotateTool.dragged).toBe(true);

// cumulative from the start angle, not incremental
// (down at (10,0), moves to (0,10) then (-10,0) → setRotation called with π/2 then π)

// below the 0.05 rad threshold the tool is not flagged as dragged
// (fresh tool, down at (10,0), move to a point 0.03 rad away → dragged stays false)

// moves without a pointer down do nothing; missing ctx.view does not throw
```

Reset `RotateTool.dragged = false` in `beforeEach`.

- [ ] **Step 6: Run to verify failure**

Run: `npx vitest run app/engine/tools/RotateTool.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 7: Implement `ViewHooks` and `RotateTool`**

`app/types.ts`: add the `ViewHooks` interface and `view?: ViewHooks` to `ToolRunContext` with the doc comment from the Interfaces block (`import type` discipline preserved — `ViewHooks` uses only plain objects).

`app/engine/tools/RotateTool.ts`: `RotateToolConfig extends ToolConfig { readonly id: "rotate-tool" }`. Class `RotateTool extends Tool<RotateToolConfig>`: `static dragged = false`; private `startAngle = 0`, `startRotation = 0`. `onPointerDown`: `super` first; `const view = this.ctx.view; if (!view) return;` then `startAngle = Math.atan2(e.global.y - c.y, e.global.x - c.x)` with `c = view.getCenter()`, `startRotation = view.getRotation()`. `onPointerMove`: if `!Tool.isPointerDown` or no `view` return; `delta = angleDelta(startAngle, current)`; `view.setRotation(startRotation + delta)`; if `Math.abs(delta) > 0.05` set `RotateTool.dragged = true`. `onPointerUp`/`onPointerUpOutside`/`onPointerCancel`: `super` only. Export `paint(): void {}` (no geometry).

- [ ] **Step 8: Run to verify pass**

Run: `npx vitest run app/engine/tools/RotateTool.test.ts`
Expected: PASS.

- [ ] **Step 9: Define, register, wire toolbar, move Rect's shortcut**

`app/components/tool/Rotate.tsx`: `id: "rotate-tool"`, `name: "Rotate"`, `defaultConfig: {}`, `shortcut: "r"`, `Icon: RotateCwIcon` (verified present), `Engine`, `paint`, `cursor: "grab"`.
`app/components/tool/index.ts`: export + registry key `"rotate-tool"`.
`app/components/toolbar/Toolbar.tsx`: add `<ToolButton tool={Rotate}></ToolButton>` after Eyedropper (last).
`app/components/tool/Rect.tsx`: `shortcut: "r"` → `shortcut: "u"` (human decision, spec §Resolved).

- [ ] **Step 10: Typecheck, full test run, commit**

Run: `npm run typecheck && npm test`
Expected: exit 0; all green (Rect's shortcut change needs no test — `ToolButton` reads it dynamically).

```bash
git add app/engine/core/transforms.ts app/engine/core/transforms.test.ts app/engine/tools/RotateTool.ts app/engine/tools/RotateTool.test.ts app/types.ts app/components/tool/Rotate.tsx app/components/tool/index.ts app/components/toolbar/Toolbar.tsx app/components/tool/Rect.tsx
git commit -m "feat(tools): rotate tool with pure view-transform math"
```

---

### Task 4: Canvas view wiring (hold-R, H flip, hitArea coverage)

**Files:**
- Modify: `app/components/canvas/Canvas.tsx`
- Modify: `app/engine/core/transforms.ts` (add `mirroredRect`)
- Test: `app/engine/core/transforms.test.ts` (add `mirroredRect` cases)
- Modify: `docs/SMOKE-TEST.md`

**Interfaces:**
- Consumes: `angleDelta`/`boundingBox`/`pivotPosition` (Task 3), `RotateTool.dragged` + `Rotate` definition (Task 3), `useTool()` (`tool`, `setTool`, `selectTool`, `ctx`), `useKeyPress`, `viewportBridge`/`bridge` refs, `artboardRef` — all already in `Canvas.tsx`.
- Produces: nothing new for later tasks; this task completes the feature. Adds `mirroredRect(rect: { x: number; y: number; width: number; height: number }, flipped: boolean): { x: number; y: number; width: number; height: number }` to `transforms.ts`.

- [ ] **Step 1: Write the failing `mirroredRect` test**

Append to `transforms.test.ts`:

```ts
// horizontal mirror of a rect about x = 0
expect(mirroredRect({ x: 0, y: 10, width: 100, height: 50 }, true)).toEqual({ x: -100, y: 10, width: 100, height: 50 });
expect(mirroredRect({ x: 0, y: 10, width: 100, height: 50 }, false)).toEqual({ x: 0, y: 10, width: 100, height: 50 });
expect(mirroredRect({ x: -30, y: 0, width: 10, height: 1 }, true)).toEqual({ x: 20, y: 0, width: 10, height: 1 });
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run app/engine/core/transforms.test.ts`
Expected: FAIL — `mirroredRect` not exported.

- [ ] **Step 3: Implement `mirroredRect`**

Flipped: `x: -(rect.x + rect.width)` (width/height unchanged); otherwise return the rect unchanged.

- [ ] **Step 4: Wire the view hooks into `Canvas.tsx`**

In `Canvas`: get `ctx` from `useTool()`; in a `useEffect` (deps `[ctx]`), assign `ctx.view` implementing `ViewHooks` and clear it on cleanup. Implementations read lazily so async bridge refs work (same pattern as `applyPanelSize`):
- `getRotation: () => viewportBridge.getViewport()?.rotation ?? 0`
- `getCenter: () => { const app = bridge.getApp(); return { x: (app?.screen.width ?? 1280) / 2, y: (app?.screen.height ?? 720) / 2 }; }`
- `setRotation(r)`: `const vp = viewportBridge.getViewport(); if (!vp || !bridge.getApp()) return;` compute `localCenter = vp.toLocal(center)`, then `const pos = pivotPosition(center, vp.scale.x, localCenter, r)`; set `vp.rotation = r; vp.x = pos.x; vp.y = pos.y;` then call the hitArea sync defined in Step 6.

- [ ] **Step 5: Wire hold-R tap/hold semantics**

In `Canvas`: `const prevToolRef = useRef<Tool<any> | null>(null)` and

```ts
useKeyPress(
  ["r"],
  () => {
    RotateTool.dragged = false;
    prevToolRef.current = tool;          // closure value: pre-update, correct regardless of
    selectTool(Rotate);                  // listener order vs the Toolbar's own "r" binding
  },
  () => {
    if (RotateTool.dragged && tool.id === "rotate-tool") setTool(prevToolRef.current!);
  },
);
```

(`tool` in the keyup closure is the post-selectTool render's value — React has re-rendered by keyup. Tap without drag leaves Rotate selected; a tool clicked mid-hold means `tool.id !== "rotate-tool"` and wins.)

- [ ] **Step 6: Wire H flip + hitArea coverage (Review Focus #5)**

In `Canvas`:
- `useKeyPress(["h"], () => { const a = artboardRef.current; if (!a) return; a.scale.x *= -1; syncArtboardHitArea(); })`
- Extract `syncArtboardHitArea()`: reads `const vp = viewportBridge.getViewport()`; if none, return; computes the coverage rect — if `vp.rotation % (2π)` is ~0 (within 1e-6), `vp.forceHitArea(null)` and use `vp.hitArea`; otherwise compute `bbox = boundingBox([[0,0],[w,0],[0,h],[w,h]].map(p => vp.toLocal(p)))` with `w/h = app.screen.width/height` and `vp.forceHitArea(bbox)`; finally assign `artboardRef.current.hitArea = mirroredRect(coverage, artboardRef.current.scale.x < 0)`.
- Update `onMovedEnd` to assign `mirroredRect(viewport.hitArea, artboardRef.current.scale.x < 0)` instead of the raw rect (flip-aware).
- `setRotation` (Step 4) calls `syncArtboardHitArea()` after setting the transform.
- Note: `forceHitArea` is pixi-viewport's sanctioned permanent override; `update()` only reassigns the default hitArea while `forceHitArea` is unset (verified `pixi_viewport.js:1488`), and `forceHitArea(null)` restores the default — matching the pre-rotation state.

- [ ] **Step 7: Verify**

Run: `npm run typecheck && npm test && npx prettier --check app/components/canvas/Canvas.tsx app/engine/core/transforms.ts`
Expected: exit 0 on all three.

- [ ] **Step 8: Update `docs/SMOKE-TEST.md`**

Append a "View tools" section in the file's existing format with these six manual checks:
1. Draw with B, tap `R` → Rotate selected (toolbar pressed); `H`/`B` still work.
2. Hold `R`, drag ~45° → canvas rotates; draw a stroke, rotate back → stroke is axis-aligned in world space (no baked-in rotation); pointer events reach all four screen corners (no dead zones); space-pan still works.
3. Press `H` → view mirrors; draw → stroke lands on the visually correct side; press `H` again → strokes unmoved.
4. Press `N` (Pixel Pencil): fast stroke → no gaps; stamps align to a grid; set opacity < 1 → no darker seams where stamps overlap.
5. Rotate ~30° + `H` together, then pan/zoom → no drift or jump.
6. Two tabs on the same piece: a pixel stroke drawn in tab A appears in tab B without reload.

- [ ] **Step 9: Commit**

```bash
git add app/components/canvas/Canvas.tsx app/engine/core/transforms.ts app/engine/core/transforms.test.ts docs/SMOKE-TEST.md
git commit -m "feat(canvas): hold-R rotate, H flip, rotated hitArea coverage"
```
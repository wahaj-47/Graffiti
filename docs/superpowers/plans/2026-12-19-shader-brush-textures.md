# Shader Brush Textures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the built-in Chalk and Spray brush presets render real grain/scatter via a parametric fragment-shader filter, with a seam for future custom brush textures — no Yjs schema changes.

**Architecture:** Keep the existing Graphics ribbon paint path; attach a Pixi 8 `Filter` (custom GLSL fragment shader) to the stroke's Graphics while rendering, so `paintStroke`'s scratch-composite and `LiveStroke` both pick the texture up for free. All texture decisions (which preset, grain/scatter amounts, per-stroke seed) are pure functions in `app/engine/brushes/` — unit-tested headlessly; the GLSL filter and renderer wiring are verified by typecheck + the smoke test.

**Tech Stack:** PixiJS 8.13 (`Filter`, `Graphics.filters`), TypeScript strict ESM, Yjs (unchanged), Vitest (node env), React/@pixi/react.

**Spec:** `docs/superpowers/specs/2026-12-19-shader-brush-textures-design.md`

## Global Constraints

- `app/engine/` stays free of React/DOM imports; Pixi is allowed (`brush/painter.ts` precedent).
- No Yjs data-shape changes, no migration: texture lives in the open `config: Record<string, unknown>` snapshot taken at stroke start.
- Spray is width-independent scatter (user decision 2026-12-19, option a); no centerline falloff.
- Pixi 8.13 render signature is a single options object (`painter.ts` precedent) — do not use the two-arg form.
- Strict TS with `verbatimModuleSyntax`: `import type` for type-only imports.
- Tests live in `app/**/*.test.ts`, node environment, run with `npm test`; verify types with `npm run typecheck` after every task.
- Prettier printWidth 120.

## Review Focus

- Strokes persisted before this change (no `brushTexture` in config) must render exactly as today's smooth ribbon → pinned by Task 1's default test and Task 4's `round → null` test.
- The Eraser must never receive a grain filter (its pixels are destination-out; a filter would break erase) → pinned by Task 4's "only paint-brush exposes a shader hook" test.
- User-saved presets (Yjs `presets` map) saved while a textured brush was active must carry the texture → save flow already spreads `tool.getConfig()`; smoke-test item in Task 5.
- Two browser tabs drawing with Chalk/Spray must show the same grain (seed = synced stroke id) → smoke-test item in Task 5.
- Canvas resize / undo-of-removal triggers a full layer re-raster; textured strokes must re-raster correctly at the new size → smoke-test item in Task 5.

---

### Task 1: Pure texture params and stroke seed

**Files:**
- Create: `app/engine/brushes/texture.ts`
- Test: `app/engine/brushes/texture.test.ts`

**Interfaces:**
- Consumes: nothing (first task).
- Produces:
  - `textureParams(config: Record<string, unknown>): { grain: number; scatter: number } | null` — returns `null` for missing/unknown/`"round"` texture; for `"chalk"` → `{ grain: config.grain ?? 0.75, scatter: config.scatter ?? 0 }`; for `"spray"` → `{ grain: config.grain ?? 0, scatter: config.scatter ?? 0.65 }`. Both numbers clamped to `[0, 1]`.
  - `strokeSeed(strokeId: string): number` — FNV-1a hash of the id mapped into `[0, 1)`.

- [ ] **Step 1: Write the failing test** in `app/engine/brushes/texture.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { strokeSeed, textureParams } from "./texture";

describe("textureParams", () => {
  it("returns null when no texture is set", () => {
    expect(textureParams({})).toBeNull();
    expect(textureParams({ brushTexture: "round" })).toBeNull();
    expect(textureParams({ brushTexture: "airbrush" })).toBeNull(); // unknown kind
  });

  it("resolves chalk and spray defaults", () => {
    expect(textureParams({ brushTexture: "chalk" })).toEqual({ grain: 0.75, scatter: 0 });
    expect(textureParams({ brushTexture: "spray" })).toEqual({ grain: 0, scatter: 0.65 });
  });

  it("honours explicit grain/scatter and clamps to [0, 1]", () => {
    expect(textureParams({ brushTexture: "chalk", grain: 0.5, scatter: 2 })).toEqual({ grain: 0.5, scatter: 1 });
    expect(textureParams({ brushTexture: "spray", grain: -1 })).toEqual({ grain: 0, scatter: 0.65 });
  });
});

describe("strokeSeed", () => {
  it("is deterministic and in [0, 1)", () => {
    expect(strokeSeed("abc")).toBe(strokeSeed("abc"));
    expect(strokeSeed("abc")).not.toBe(strokeSeed("abd"));
    for (const id of ["", "a", "1234", "client-9-xkcd"]) {
      const s = strokeSeed(id);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThan(1);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/engine/brushes/texture.test.ts`
Expected: FAIL — module `./texture` not found.

- [ ] **Step 3: Implement `app/engine/brushes/texture.ts`**

No Pixi imports (pure logic, node-testable). `textureParams` reads `config.brushTexture` as a string union; unknown strings fall through to `null`. `strokeSeed`: standard FNV-1a (offset basis `2166136261`, prime `16777619`, 32-bit wrap via `Math.imul`/`>>> 0`), then divide by `2 ** 32`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/engine/brushes/texture.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/engine/brushes/texture.ts app/engine/brushes/texture.test.ts
git commit -m "feat(engine): pure texture params and stroke seed for grain filter"
```

---

### Task 2: Config fields, presets, and DetailsPanel wiring

**Files:**
- Modify: `app/engine/tools/PaintBrush.tsx` (component `defaultConfig`), `app/engine/tools/PaintBrush.ts` (engine config interface — both files named PaintBrush.ts(x); the interface lives in `app/engine/tools/PaintBrush.ts`), `app/engine/brushes/presets.ts`, `app/components/details/DetailsPanel.tsx`
- Test: `app/engine/brushes/presets.test.ts`

**Interfaces:**
- Consumes: `BuiltInBrush` shape from `app/engine/brushes/presets.ts`.
- Produces:
  - `PaintBrushConfig` gains optional `brushTexture?: "round" | "chalk" | "spray"`, `grain?: number`, `scatter?: number` (no GProperty decorators — texture is not a user-facing slider in this cut).
  - `PaintBrush.defaultConfig` (component) gains `brushTexture: "round"` so `resolveToolConfig` carries it and user presets save with it.
  - `BuiltInBrush` gains optional `brushTexture?: "round" | "chalk" | "spray"`.

- [ ] **Step 1: Update the failing test** in `app/engine/brushes/presets.test.ts`

The "only uses knobs" test currently asserts `Object.keys(brush).sort()` equals `["id", "name", "opacity", "radius", "smoothing"]`. Change it to: every brush's keys are a subset of `["id", "name", "opacity", "radius", "smoothing", "brushTexture"]`, every brush has `brushTexture` defined, and its value is one of `"round" | "chalk" | "spray"`. Add one assertion: `BUILTIN_BRUSHES.find(b => b.id === "chalk")?.brushTexture === "chalk"` and likewise `"spray"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/engine/brushes/presets.test.ts`
Expected: FAIL (missing brushTexture).

- [ ] **Step 3: Implement**

- `app/engine/tools/PaintBrush.ts`: add the three optional fields to `PaintBrushConfig`.
- `app/components/tool/PaintBrush.tsx`: add `brushTexture: "round"` to `defaultConfig`.
- `app/engine/brushes/presets.ts`: add `brushTexture?: "round" | "chalk" | "spray"` to `BuiltInBrush`; set `"chalk"` on the Chalk entry, `"spray"` on the Spray entry (all others unchanged — `textureParams` treats missing as round).
- `app/components/details/DetailsPanel.tsx`, built-in button onClick: add `brushTexture: brush.brushTexture` to the config object passed to `new PaintBrushDef.Engine(...)` (alongside `radius`/`opacity`/`smoothing`). The user-preset save flow already spreads `tool.getConfig()` — no change there.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/engine/brushes/presets.test.ts && npm run typecheck`
Expected: PASS / clean typecheck

- [ ] **Step 5: Commit**

```bash
git add app/engine/tools/PaintBrush.ts app/components/tool/PaintBrush.tsx app/engine/brushes/presets.ts app/components/details/DetailsPanel.tsx app/engine/brushes/presets.test.ts
git commit -m "feat: brushTexture config on PaintBrush and built-in presets"
```

---

### Task 3: GLSL grain filter factory

**Files:**
- Create: `app/engine/brush/grainFilter.ts`

**Interfaces:**
- Consumes: `textureParams`/`strokeSeed` from Task 1.
- Produces: `makeGrainFilter(params: { grain: number; scatter: number }, strokeId: string): Filter` (Pixi `Filter`).

No unit test — constructing a `Filter` needs the Pixi runtime; this task is verified by typecheck, and the visual behavior by the Task 5 smoke test.

- [ ] **Step 1: Implement `app/engine/brush/grainFilter.ts`**

`import { Filter } from "pixi.js"` (engine Pixi usage precedent: `brush/painter.ts`). Build one shared fragment shader string with uniforms `uSeed`, `uGrain`, `uScatter` (f32) and a `uTip` sampler (custom-texture seam; bind a 1×1 white `Texture` for now and multiply into coverage — always 1.0 until texture upload lands).

Shader skeleton (tune constants visually, keep it deterministic — integer-style hash, not `sin` of large floats):

```glsl
precision mediump float;
varying vec2 vTextureCoord;
uniform sampler2D uTip;
uniform float uSeed, uGrain, uScatter;

float hash(vec2 cell) {
  vec2 p = fract(cell * vec2(123.34, 456.21) + uSeed);
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec4 c = texture(uTip, vTextureCoord);
  float n = hash(floor(vTextureCoord * 64.0));
  // chalk: speckle dropout + alpha grain; spray: scatter dropout (width-independent, per spec)
  float speckle = mix(1.0, step(1.0 - uGrain, n), step(0.001, uGrain));
  float scatter = mix(1.0, step(1.0 - uScatter, n), step(0.001, uScatter));
  float chalkGrain = mix(1.0, 0.55 + 0.45 * n, step(0.001, uGrain));
  gl_FragColor = c * vec4(1.0, 1.0, 1.0, speckle * scatter * chalkGrain);
}
```

Create the filter with `new Filter({ fragment: ..., uniformData: { uSeed: { value: strokeSeed(strokeId) }, uGrain: { value: params.grain }, uScatter: { value: params.scatter }, uTip: ... } })`. **Verify the exact `Filter` options/uniformData shape against the installed pixi.js 8.13 typings** (`node_modules/pixi.js`) and adapt — the plan fixes intent (uniform names + semantics), not the API spelling. Cache the white texture and the shader string at module scope; do not rebuild them per call.

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm test`
Expected: clean typecheck; all tests pass.

- [ ] **Step 3: Commit**

```bash
git add app/engine/brush/grainFilter.ts
git commit -m "feat(engine): GLSL grain/scatter filter for textured strokes"
```

---

### Task 4: Render dispatch — filter reaches both render consumers

**Files:**
- Modify: `app/types.ts`, `app/components/tool/PaintBrush.tsx`, `app/engine/brush/painter.ts`, `app/components/artboard/LayerRenderer.tsx`, `app/components/artboard/LiveStroke.tsx`
- Test: `app/components/tool/PaintBrush.test.ts` (new — node env, mirrors how `presets.test.ts` already imports the definition)

**Interfaces:**
- Consumes: `makeGrainFilter` (Task 3), `textureParams` (Task 1).
- Produces:
  - `types.ts`: `export type ShaderHook = (config: Record<string, unknown>, strokeId: string) => import("pixi.js").Filter | null;` and `ToolDefinition.shader?: ShaderHook`.
  - `paintStroke(renderer, target, record, instructions, paint, filter?)` — optional 6th param; applies `filter` to `scratchGraphics.filters` for the scratch render and clears it afterwards. Erase branch behavior unchanged (callers never pass a filter for erase strokes).

- [ ] **Step 1: Write the failing test** in `app/components/tool/PaintBrush.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { PaintBrush as PaintBrushDef } from "./PaintBrush";
import { Eraser } from "./Eraser";

describe("shader hook dispatch", () => {
  it("only the paint brush exposes a shader hook", () => {
    expect(typeof PaintBrushDef.shader).toBe("function");
    expect((Eraser as { shader?: unknown }).shader).toBeUndefined();
  });

  it("returns null for round/missing texture (legacy strokes stay smooth)", () => {
    expect(PaintBrushDef.shader!({}, "stroke-1")).toBeNull();
    expect(PaintBrushDef.shader!({ brushTexture: "round" }, "stroke-1")).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/components/tool/PaintBrush.test.ts`
Expected: FAIL — `shader` undefined on the definition.

- [ ] **Step 3: Implement the dispatch**

- `app/types.ts`: add `ShaderHook` type (type-only pixi import) and `shader?: ShaderHook` on `ToolDefinition`.
- `app/components/tool/PaintBrush.tsx`: `shader: (config, strokeId) => { const p = textureParams(config); return p ? makeGrainFilter(p, strokeId) : null; }`.
- `app/engine/brush/painter.ts`: add the optional `filter` param to `paintStroke`; set `scratchGraphics.filters = filter ? [filter] : null` right after `scratchGraphics.clear()`; leave the erase/composite logic untouched.
- `app/components/artboard/LayerRenderer.tsx`: in the paint loop, `const filter = definition.shader?.(record.config, record.id) ?? null;` and pass it as the 6th arg.
- `app/components/artboard/LiveStroke.tsx`: compute the same filter from `record.config` + `record.id` and set it via the `filters` prop on `<pixiGraphics>` (Pixi 8 plural; `global.d.ts` types the element from `Graphics`, so TS catches a wrong name). A fresh `Filter` per observe is acceptable — live strokes are singletons per client; note it with a one-line comment if it reads surprising.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/components/tool/PaintBrush.test.ts && npm run typecheck && npm test`
Expected: PASS / clean / all pass

- [ ] **Step 5: Commit**

```bash
git add app/types.ts app/components/tool/PaintBrush.tsx app/components/tool/PaintBrush.test.ts app/engine/brush/painter.ts app/components/artboard/LayerRenderer.tsx app/components/artboard/LiveStroke.tsx
git commit -m "feat: dispatch grain filter through paintStroke and LiveStroke"
```

---

### Task 5: Gallery swatch hints and smoke-test items

**Files:**
- Modify: `app/components/details/DetailsPanel.tsx` (`Swatch` component + both call sites), `docs/SMOKE-TEST.md`

**Interfaces:**
- Consumes: `BuiltInBrush.brushTexture` (Task 2); user presets read `preset.config.brushTexture` the same way.
- Produces: `Swatch` accepts an optional `texture?: string` prop.

- [ ] **Step 1: Add texture hints to `Swatch`**

`Swatch({ radius, opacity, color, texture })`: when `texture === "spray"`, render the circle as a dot field — `backgroundImage: radial-gradient(circle, ${color} 1px, transparent 1.5px)`, `backgroundSize: 4px 4px`, `backgroundColor: "transparent"`. When `texture === "chalk"`, keep the solid circle but overlay mottling — second background layer `radial-gradient(circle, transparent 35%, ${color} 36%)` at `backgroundSize: 5px 5px` with `backgroundBlendMode: "normal"` and reduced `opacity`. Everything else renders exactly as today. Both call sites (built-in gallery, user presets) pass `texture` from `brush.brushTexture` / `preset.config.brushTexture`.

- [ ] **Step 2: Add smoke-test items to `docs/SMOKE-TEST.md`** (unchecked, matching the file's existing style):

- Chalk and Spray presets render visibly textured strokes (grain/speckle), Round/Marker/Flat/Ink unchanged.
- Two tabs on the same piece draw identical grain for the same stroke.
- Canvas resize with textured strokes re-rasters them correctly at the new size.
- Undoing a stroke removal with textured strokes rebuilds the layer correctly.
- Saving a preset while Chalk is active, then applying it, keeps the chalk texture.

- [ ] **Step 3: Verify**

Run: `npm run typecheck && npm test`
Expected: clean / all pass

- [ ] **Step 4: Commit**

```bash
git add app/components/details/DetailsPanel.tsx docs/SMOKE-TEST.md
git commit -m "feat: texture hints in brush gallery swatches + smoke items"
```

- [ ] **Step 5: Browser verification (manual, required before marking smoke items)**

Run `npm run dev`, open two tabs on one piece: draw with Chalk and Spray, confirm grain differs from Round, both tabs match, resize, undo. Check the smoke items off only after this pass.
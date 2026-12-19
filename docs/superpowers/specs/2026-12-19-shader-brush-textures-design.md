# Shader brush textures (chalk/spray that look like chalk/spray) — design

Date: 2026-12-19 · Status: approved · Size: project

## Intent

The built-in brush presets only vary radius/opacity/smoothing — Chalk draws a smooth low-alpha
ribbon, Spray draws a smooth wider ribbon (2026-12-18 preset spec explicitly deferred texture).
Make the fragment shader the brush: a parametric grain/scatter shader applied to PaintBrush strokes
so Chalk reads as chalk and Spray reads as spray, with a seam that later supports custom brush
presets and user textures without schema changes.

## Goals

- Chalk, Spray (and any future texture preset) render visibly different material: grain, speckle,
  scatter — not just alpha.
- The built-in gallery swatches hint at the texture (CSS only): spray gets a dotted ring, chalk a
  mottled fill — otherwise the gallery reads identical until the user draws.
- Round/Marker/Flat/Ink render exactly as today (grain amount 0 → shader is a pass-through).
- Every connected client renders the same stroke geometry; grain pattern is seeded per stroke.
- One config field per stroke decides the texture; syncs through the existing Yjs config snapshot,
  undo included, with no schema migration (config is an open `Record<string, unknown>`).

## Non-goals

- Mesh/stamp brush engine (per-stroke tip geometry, quad strips, custom materials). The filter
  approach below is deliberately the smaller cut; the mesh path is the upgrade when custom tip
  shapes land.
- Texture upload / brush-tip editor UI. The shader exposes a `uTip` sampler seam for it; building
  the upload flow is a separate feature.
- Eraser textures, per-preset parameter sliders in the DetailsPanel (texture is fixed per built-in
  preset for now), user-preset texture controls.
- No new Yjs data shapes; no migration.

## Constraints

- `app/engine/` stays free of React/DOM imports (Pixi is allowed — `brush/painter.ts` already
  imports it).
- Render dispatch has exactly two consumers: `LayerRenderer` via `paintStroke` (committed strokes,
  scratch + opacity composite) and `LiveStroke` (in-progress, direct). Both must support the
  shader path; the Graphics path must be untouched for every other tool.
- Determinism: stroke geometry is already identical across clients (instructions + config sync).
  Grain must be seeded from something synced — the stroke id — so two tabs draw the same pattern.
- Pixi 8.13 render signature is the single options object (see `painter.ts`).

## Approaches

1. **Filter-shader grain over the existing ribbon** (chosen). Keep `paintPoints`' Graphics ribbon;
   attach a Pixi `Filter` with a custom fragment shader to the stroke's Graphics while rendering.
   The shader samples the ribbon's alpha and modulates it: chalk = seeded speckle threshold + alpha
   grain, spray = seeded scatter dropout. `paintStroke` already renders the
   stroke into scratch at full alpha then composites at stroke opacity, so grain × flow ordering is
   correct for free. ~150 lines, zero geometry code, works identically in `LiveStroke` (Graphics
   accepts a `filter`). Cost: the filter samples the stroke's bounds region and adds one pass per
   stroke commit (one-shot, not per frame); live preview re-runs the shader per observe — acceptable
   for two presets.

   **Resolved (user, 2026-12-19): (a)** — spray ships as width-independent seeded scatter; the
   airbrush center falloff is deferred to the mesh engine. (b) width-encoded bands and (c) two-pass
   were rejected: (b) costs +40 lines and banding tuning for one preset's falloff, (c) is heavy.
2. **Mesh + custom material** (the Photoshop-style engine). Build a ribbon mesh (quad strip, UVs
   from arc length, round caps), render with a custom `Shader` material. Precise, one draw call,
   pressure-aware UVs, the real foundation for tip textures and spacing. But: new geometry code,
   Pixi 8 custom-material API risk, LiveStroke needs per-stroke RenderTexture plumbing to keep the
   no-double-blend composite. Overbuilt for two presets today.
3. **Seeded particle speckles in `paintPoints`** (pre-shader proposal). CPU-side scattered dots.
   Deterministic and simple, but it is not a shader, cannot later grow a texture sampler, and
   multiplies draw primitives on long strokes — the opposite of the 10k-stroke target. Rejected.

## What the user decided

- "Go straight to shader" (2026-12-19): rejected the speckle two-stage plan in favor of the shader
  path now. This doc scopes the shader path at filter granularity (approach 1) as the smallest
  complete version; approach 2 remains the stated upgrade path.

## How it gets built (builder's calls)

- New `app/engine/brush/grainShader.ts` (or similar): GLSL source + a factory
  `makeGrainFilter(config, strokeId): Filter` returning a filter with uniforms `uSeed` (hash of
  stroke id), `uGrain`, `uScatter`, `uTip` (sampler, bound to a 1×1 white texture until custom
  textures land). Deterministic value-noise hash (integer-style, not `sin` of large floats) so the
  pattern is stable across GPUs — cross-GPU pixel-exact grain is not promised, cross-tab identical
  geometry is.
- `PaintBrushConfig` gains `brushTexture?: "round" | "chalk" | "spray"` plus optional `grain` /
  `scatter` numbers; defaults resolve in the shader factory when absent. `BUILTIN_BRUSHES` entries
  set them (Chalk: grain ~0.7; Spray: scatter ~0.6 + falloff; others `"round"`).
- Dispatch: `ToolDefinition` keeps `paint`; add an optional `shader?: (config) => Filter | null`
  hook (or equivalent) that `paintStroke` and `LiveStroke` consult. `paintStroke` attaches the
  filter to `scratchGraphics` for non-erase strokes when the hook returns a filter; erase path
  unchanged. `LiveStroke` sets `filters` on its `pixiGraphics` (Pixi 8 plural; `global.d.ts`
  types the element from `Graphics`, so TS catches a wrong name).
- `DetailsPanel` applies presets by spreading only `radius/opacity/smoothing` into the engine
  config today — the plan must spread the full built-in preset config (incl. `brushTexture`,
  `grain`, `scatter`) so texture survives tool switches. This is the only place `BUILTIN_BRUSHES`
  becomes stroke config.
- Rebuild path: resize/undo/layer-delete re-run `paintStroke` for every stroke in the layer —
  already O(N) full re-raster, so the filter's per-stroke constant is accepted, not cached.
  Smoke-test line added for resize with textured strokes.
- `paintStroke`'s erase branch and the compositing math are untouched.
- Tests (node env, pure logic only): seed-hash determinism (same stroke id → same seed), texture
  param resolution per built-in preset, preset keys ⊆ PaintBrush defaults (extends
  `brushes/presets.test.ts`). GLSL itself is not headless-testable — add a `docs/SMOKE-TEST.md`
  item: chalk/spray visibly textured, two tabs render the same grain, and a canvas resize with
  textured strokes re-rasters correctly.
- Performance guard: chalk/spray commit cost is one filter pass; if live-preview grain is janky at
  120Hz pointer rates, throttle via the existing 30ms flush (no new mechanism).

## Left to the builder

Exact GLSL, filter region sizing, whether the filter lives on the Graphics or a wrapper Container,
hash function choice, and the precise grain/scatter constants per preset (tune visually in the
browser against the Photoshop model: scattering + grain + low flow for chalk; high scatter +
falloff for spray).

## Known limits (accepted)

- Grain pattern may differ slightly between GPU vendors within one session's collaboration
  (shader precision); stroke shape and position never differ.
- Filter samples the stroke's bounding box; very long diagonal strokes cost more than compact ones.
- Live strokes show grain immediately (shader runs per observe); committed strokes pay it once.
# Spray brush: renderer-side accumulation

**Status:** draft for approval · **Size:** small-to-medium · **Date:** 2026-12-20

## Goal

Make the spray brush feel like a real airbrush — soft-edged, grainy, and **denser where the
pointer moves slowly** — without changing what is stored in Yjs. The buildup is *faked in the
renderer* as a deterministic function of the recorded path plus the stroke id.

## Constraints (agreed)

- **Persistent** — the look must survive commit and reload.
- **Collaborative + deterministic** — every client renders identical dots from the same synced data.
- **No Yjs growth** — no new instruction types, no per-tick particles in the document.
- **In-pipeline** — stay on the existing `paint(g, …)` + `shader` Graphics contract; no
  sprite/particle architecture.

## Current state

- Spray is the **paint-brush tool with `brushTexture: "spray"`** — there is no separate engine class.
- `paint` → `paintPoints` draws **one solid ribbon** (tapered quads + circle caps, a single `fill()`).
- `shader` → `makeGrainFilter({ grain: 0, scatter: 0.65 }, strokeId)` punches **uniform** dropout
  holes out of that ribbon.
- Why it doesn't feel like spray: a solid ribbon has hard edges and a uniform body, and uniform
  dropout is the *opposite* of spray (dense center, sparse soft edges). It reads as a stippled line.
- `StrokeTool` emits a point only on ≥1px movement, throttled to 30ms. So **point spacing is a speed
  proxy** (close points = slow, far points = fast) and there is **no time signal** in the data.

## Design

### Rendering model — a seeded dot cloud

For spray, replace the solid ribbon with a cloud of small seeded dots.

- New pure function `sprayDots(points, radius, seed): SprayDot[]` in
  `app/engine/brushes/spray.ts` — **Pixi-free, so it is unit-testable** (same style as
  `texture.test.ts`).
- **Continuous trail:** resample the path to centerline samples at a fixed small spatial step
  (linear interpolation between consecutive points). The trail stays connected regardless of speed.
- **Faked accumulation:** per-sample dot count scales *inversely* with the local point spacing —
  slow/packed points → many dots → dense; fast/spread points → few dots → sparse.
- **Soft edge:** each dot is offset from the centerline by a seeded Gaussian (Box–Muller on a small
  deterministic PRNG seeded from `strokeSeed(strokeId)`), sigma ≈ `radius / 2.5`, clamped to
  `radius`. Softness comes from *density falloff*, not per-dot blur — dense center, sparse fringe.
- **Determinism:** same `(points, config, strokeId)` → identical dots on every client. No
  `Math.random` anywhere in the render path.

### Drawing

- New `paintSpray(g, dots, color)` draws the dots into the Graphics. To get grain *and* accumulation
  (overlap darkening), dots are bucketed into a few alpha levels and each bucket filled once:
  overlaps across buckets darken, within a bucket the shape stays clean.
- Engine `paint` (`app/engine/tools/PaintBrush.ts`) branches on `config.brushTexture`:
  `"spray"` → `sprayDots` + `paintSpray`; everything else → existing `paintPoints`.

### Drop the grain filter for spray

The dots *are* the texture; a scatter filter on top would just delete random dots. The `shader` hook
returns `null` for spray (chalk / round / marker / flat / ink are unchanged). The `grain`/`scatter`
config on the spray preset becomes vestigial.

### Seed plumbing

- `paint` gains an **optional 4th argument `strokeId?: string`**. This is backward-compatible:
  existing `(g, instructions, config) => void` paints still satisfy the widened type.
- Widen `ToolDefinition.paint` (`app/types.ts`) and `PaintFn` (`app/engine/brush/painter.ts`);
  pass `record.id` at the two call sites — `LiveStroke.tsx` and `paintStroke` — both of which
  already hold it.
- Spray seeds via `strokeSeed(strokeId ?? "")`, mirroring the existing `shader(config, strokeId)`
  convention (`grainFilter.ts` already does exactly this for grain). `strokeSeed("")` is a fixed
  value, so headless tests stay deterministic.

## Files touched

| File | Change |
|---|---|
| `app/engine/brushes/spray.ts` **(new)** | pure `sprayDots` + tiny seeded PRNG |
| `app/engine/brush/geometry.ts` | `paintSpray` Graphics drawer (bucketed alpha) |
| `app/engine/tools/PaintBrush.ts` | branch on `brushTexture`; accept `strokeId` |
| `app/types.ts` | `paint` signature `+ strokeId?` |
| `app/engine/brush/painter.ts` | `PaintFn` `+ strokeId?`; pass `record.id` |
| `app/components/artboard/LiveStroke.tsx` | pass `record.id` |
| `app/components/tool/PaintBrush.tsx` | `shader` returns `null` for spray |

## Tests

`app/engine/brushes/spray.test.ts` (pure logic, no Pixi):

- determinism — same input → identical dot list;
- speed → density — packed points produce more dots than spread points;
- single point → exactly one dab;
- empty / NaN-safe.

## Open questions (aesthetic — tune in the browser, not blockers)

1. **Dot alpha profile + bucket count** — how much overlap darkening reads as "slow = dark".
2. **Dot size, spatial step, K_max** — grain coarseness vs. perf on very long strokes.
3. **Perfectly still = one dab** (no buildup-over-time) — the accepted limitation of a clockless,
   deterministic model. Confirm this is OK.

## Out of scope

- Time-based accumulation (would need a clock or Yjs growth).
- Pressure/velocity-dependent flow beyond the point-spacing proxy.
- Any change to chalk or the other textures.
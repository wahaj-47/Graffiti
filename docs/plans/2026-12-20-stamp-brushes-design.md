# Stamp brushes (PNG upload) — design

## Goal
Let artists import their own brush tips as PNG images and paint with them: the image is stamped
along the stroke path. Brushes are **synced with collaborators** (stored in the Yjs doc) and the
stamping is deterministic across clients.

## Decisions (approved)
- **Storage:** the synced Yjs `stamps` map (`stampId -> PNG data URL`). Uploads/deletes use a
  non-undoable `"stamps"` origin, so they persist with the piece and reach every collaborator live.
  (Originally `localStorage`/personal — superseded because stamped art must be visible to others.)
- **Rendering:** stamp brushes need a **sprite-based** render path — Pixi `Graphics` draws vector
  shapes only and cannot draw images. This is the main new work.
- **Dynamics (MVP):** spacing-based placement + scale-to-radius. No jitter/scattering yet.
- **Color:** stamps use the PNG's own colors. Tinting by brush color is a later refinement.
- **Live preview** shows the real stamped brush (same sprite path as committed strokes).

## Data model
- New `brushTexture: "stamp"` on `PaintBrushConfig`.
- Config carries `stampId: string` (the key into the synced Yjs `stamps` map) plus the usual
  `radius` / `opacity`.
- A stamp brush is selected like any other preset; its swatch is the uploaded image.

## Pure core (testable, no Pixi)
`app/engine/brushes/stamp.ts` — `stampPlacements(instructions, config, opts?) -> Stamp[]`:
- walk the stroke path and emit a stamp every `spacing` units (spacing derived from radius, like
  spray's `step`),
- scale each stamp to the brush `radius`,
- seeded by `strokeSeed(strokeId)` so output is deterministic and matches across collaborators,
- return `[]` for empty input or non-positive radius.

`Stamp { x: number; y: number; scale: number }` (rotation/alpha reserved for the dynamics phase).

## Texture cache & loading
- **Texture cache:** decode the stored PNG data URL into a Pixi `Texture`, cached by `stampId`
  (module-level, rebuilt per client).
- **Who loads it:** `LayerRenderer` (always mounted, one per layer) preloads on mount and whenever
  the `stamps` map changes, so committed stamp strokes render even with the Brushes panel closed.
  `DetailsPanel` also loads on upload for immediate local feedback. When a texture decodes it fires
  `onStampsChanged`, and `LayerRenderer` rebuilds the layer (a stroke that painted before its texture
  was ready would otherwise be skipped by the append-only repaint forever).

## Pixi rendering (the new path)
- **Texture cache:** decode the stored PNG data URL into a Pixi `Texture`, cached by `stampId`.
- **Committed (`paintStroke`):** for stamp strokes, build a `Container` of `Sprite`s from
  `stampPlacements`, render it into the scratch `RenderTexture`, then composite with stroke opacity
  (reuse the existing composite path). Sprite lifecycle managed (destroy on rebuild).
- **Live (`LiveStroke`):** for stamp strokes, render a sprite container instead of `<pixiGraphics>`.

## Upload UI
A file input in the `Brushes` section of `DetailsPanel`: pick a PNG → store it in the synced Yjs
`stamps` map → it appears as a selectable brush (swatch = the image). Collaborators see it appear
live.

## File changes
| file | change |
|---|---|
| `app/engine/brushes/stamp.ts` *(new)* | pure `stampPlacements` + `Stamp` |
| `app/engine/brushes/stamp.test.ts` *(new)* | tests for the generator |
| `app/engine/brushes/stamps.ts` *(new)* | synced Yjs `stamps` store + texture cache |
| `app/engine/tools/PaintBrush.ts` | `brushTexture: "stamp"` branch in `paint` |
| `app/engine/brush/painter.ts` | sprite render path for stamp strokes |
| `app/components/artboard/LiveStroke.tsx` | sprite container for stamp strokes |
| `app/components/details/DetailsPanel.tsx` | upload UI + stamp brush swatches |
| `app/types.ts` | extend `paint`/config contract if needed |

## Testing
- `stampPlacements`: deterministic, spacing-driven density, scale-to-radius, empty input, seeded
  stability across calls.
- Pure logic only. Sprite rendering and the upload flow are verified in the browser (no WebGL in the
  node test env), same as spray/chalk.

## Phasing
1. **MVP:** generator + synced Yjs `stamps` store + sprite render (live + committed), spacing + scale.
2. **Dynamics:** size/opacity jitter, scattering (the Photoshop "feel").
3. **Optional:** server-side brush storage for very large libraries, tinting by brush color.
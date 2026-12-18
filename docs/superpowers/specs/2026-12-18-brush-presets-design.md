# Brush presets — design

Date: 2026-12-18 · Status: approved · Size: small change

## Intent

Close the "Brush presets/sets ❌" gap in `docs/MAGMA-CLONE.md:37`: a built-in gallery of named
brushes (Magma parity) plus Photoshop-style "save current config as a preset" (the existing
DetailsPanel flow, kept and extended with previews).

## Goals

- Built-in brush set: six named PaintBrush configs (Round, Marker, Chalk, Flat, Spray, Ink),
  identical for every user, defined in code.
- User presets keep working exactly as today (shared through the Yjs `presets` map), now with a
  preview swatch; built-ins cannot be deleted or overwritten.
- Clicking a brush applies it to the active tool.

## Non-goals

- No brush-tip shapes, texture, spacing, or scatter (the engine has only radius/opacity/smoothing
  plus pen pressure — Chalk and Round will look alike until more knobs land).
- No per-tool brush variants (Eraser keeps its own settings), no import/export, no rename.
- No new Yjs data shapes; no migration.

## Constraints

- `app/engine/` stays free of React/DOM imports.
- The DetailsPanel `Presets` section is replaced by the unified `Brushes` section; the save/apply/
  delete behavior it implements moves with it (same `presets` map, same semantics).
- Strict TS, `import type` where type-only; tests live in `app/**/*.test.ts` (node env).

## Approaches

1. **Unified Brushes section in the DetailsPanel** (chosen). One panel: built-in gallery on top,
   user presets below, save input at the bottom. Least new surface — the existing Presets component
   already sits here and only needs the built-in rows and swatches added.
2. Toolbar brush strip under the tool buttons. More Magma-like placement, but the toolbar is
   tool-selection; mixing brushes there means new layout in a component that currently has none,
   and DetailsPanel is where tool properties already live.
3. Separate brush panel/dock. Cleanest separation, but a whole new panel component and dock entry
   for six static entries — overbuilt.

## What the user decided

- Built-in set plus Photoshop-style adding of user presets (this conversation, 2026-12-18).
- Clicking a built-in applies it to PaintBrush (switching tools if needed) and keeps the current
  shared color; a brush is not a color.

## How it gets built (builder's calls)

- `app/engine/brushes/presets.ts`: `BUILTIN_BRUSHES: BuiltInBrush[]` with `{ id, name, radius,
  opacity, smoothing }`; ids are stable strings, never colliding with user preset ids (which are
  random).
- Applying a built-in: `setTool(new PaintBrush(doc, {...resolveToolConfig(paintBrushDef, color),
  ...brush}, ctx))` — full config so no undefined-property gaps.
- Swatches: a CSS circle (div) sized by radius and faded by opacity — no canvas rendering.
- Engine test: every built-in preset's keys are a subset of PaintBrush defaults and values are in
  range; the existing Presets smoke-test item in `docs/SMOKE-TEST.md` gets checked off only after
  a real browser run (stays unchecked in this change).

## Left to the builder

Exact spacing/sizing of the section, swatch dimensions, and whether the save input keeps its
current styling — visual polish, no behavior change.
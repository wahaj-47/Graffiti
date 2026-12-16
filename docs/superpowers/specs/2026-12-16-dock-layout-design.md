# Docked workspace layout (Photoshop-style)

Date: 2026-12-16 · Status: approved (approach picked in conversation)

## Intent

Replace the free-floating, grip-dragged panels with a fixed Photoshop-style workspace: a full-width
top bar, a tool column on the left, docked panels on the right, and the canvas filling the center.
Panels must be dockable and re-arrangeable — draggable into tab groups, splittable, collapsible,
re-dockable — with the layout persisted per browser. Removes the floating-drag UX entirely.

## Goals

- Default layout mirrors Photoshop: top bar · left tool column · right panel column · center canvas.
- Panels: `Toolbar` (left), `DetailsPanel` (Properties), `LayerPanel`, `ChatPanel` (right column).
- Docking: drag panel headers to dock/tab/split; panels resize, collapse, maximize.
- Layout persists in localStorage (per-user UI state; not shared via Yjs — Photoshop behaves the same).

## Non-goals / anti-goals

- No multi-workspace or per-document layouts; one persisted layout per browser.
- No new panels and no menu bar; TopBar stays a fixed header (Photoshop's menu/options bar is not
  dockable either).
- No Yjs doc-shape changes; engine stays React/DOM-free.
- Anti-goal: panels that float free of the dock with no home (old `useDraggable` behavior).

## Constraints

- React Router SSRs this route → the dock shell must be client-only (first client render matches
  SSR placeholder, dock mounts via effect; `canUseDOM` from `app/client/utils.ts`).
- Pixi `Application` currently sizes to `window` (`resizeTo={window}`) → must resize to its dock
  panel container instead (pixi `resizeTo` accepts an HTMLElement; ResizeObserver as fallback).
- Overlays (`PresenceOverlay`, `ReferenceOverlay`, `CommentOverlay`) are `absolute inset-0` and
  must move inside the canvas panel's relative wrapper so they track the canvas, not the viewport.
- `verbatimModuleSyntax` strict TS; Prettier 120 cols; shadcn/zinc dark theme.
- `npm run typecheck` and `npm test` must pass after changes.

## Approaches

1. **dockview-react (chosen).** Purpose-built docking: drag-to-dock, tab groups, splits, collapse,
   maximize, and serialization for persistence. v8.11.1 supports React 19 (verified on npm).
   Trade-offs: new dependency, its own CSS to theme, client-only mount guard needed.
2. **react-resizable-panels / allotment.** Resizable columns only — no drag-to-dock or tabbing.
   Rejected: doesn't satisfy "re-arranged".
3. **Hand-rolled dock system.** No dependency, but 600–1000 LOC of drag/drop/split-tree logic — the
   most work and bug surface. Rejected for this codebase size.

## Decisions made

- Dependency: `dockview-react` (+ its CSS). Panels registered via dockview's `components` map; each
  panel component is the existing panel content, chrome stripped.
- Panel chrome: drop `useDraggable`, `GripVertical` handles, and the absolute/rounded/`bg-zinc-800`
  wrappers; dockview headers supply titles and controls. Delete `app/hooks/useDraggable.ts` (its
  `graffiti-panel-positions` localStorage key is left orphaned — harmless).
- TopBar becomes a normal flex header row (loses `absolute top-2 left-16` positioning).
- Default right column: Properties on top, Layers, Chat stacked below (tabbing available by drag).
  Default left: Toolbar as a narrow vertical icon column.
- Persistence: serialize layout via dockview API to `localStorage["graffiti-dockview-layout"]` on
  layout change; restore on mount (skip if absent → default layout).
- Theming: override dockview CSS variables (`--dv-*`) to match the zinc/shadcn dark palette.
- SSR guard: editor shell renders a placeholder until mounted, then dock + canvas mount client-side.

## Left to the builder

- Exact dockview theme CSS values and panel sizing params.
- Drop-zone/drag UX polish within dockview's defaults.
- Whether Chat defaults to tabbed with Layers if vertical space is tight (default: stacked).

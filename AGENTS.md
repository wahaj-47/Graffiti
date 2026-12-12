# AGENTS.md — Graffiti (Magma clone)

Collaborative drawing app. Current codebase ("Graffiti") is the foundation; the goal is to clone
**Magma** (https://magma.com, formerly Aggie.io): a browser-based real-time collaborative painting
app with layers, pressure-sensitive brushes, references, and multiplayer.

Read `docs/ARCHITECTURE.md` for the full system design (Yjs data model, rendering pipeline, tool
system) and `docs/MAGMA-CLONE.md` for the target feature set, gap analysis, and roadmap. **Read both
before making non-trivial changes.**

## Quick facts

- **Stack**: React Router 7 (SSR, flat routes) + Express 5 + `websocket-express` + Hocuspocus (Yjs
  server) + MongoDB (mongoose) + PixiJS 8 / `@pixi/react` / `pixi-viewport` + Tailwind v4 +
  shadcn/ui (new-york style). Storybook 9 + Vitest browser mode configured but unused.
- **Runtime**: Node 20, ESM (`"type": "module"`), TypeScript strict, `experimentalDecorators: true`
  (used by `@GProperty`).
- **Commands**:
  - `npm run dev` — dev server (HMR) on `http://localhost:5173`, API/WS on `:3000` (see below).
  - `npm run build` — `react-router build` → `build/client` + `build/server`.
  - `npm start` — production server (`node server.js`, port from `$PORT`, default 3000).
  - `npm run typecheck` — `react-router typegen && tsc -b`.
  - `npm test` — `vitest run` (node environment, `app/**/*.test.ts`; vitest.config.ts with tsconfigPaths). No lint. Do not assume CI.
- Unit tests cover the engine core (`app/engine/schema.test.ts`, `brush/geometry.test.ts`, `tools/{Line,Rect,Ellipse,StrokeTool}.test.ts`) — pure logic, no Pixi runtime. Run `npm test` after engine changes.
- **Env** (`.env`, loaded by `dotenv` in `server.js`): `DATABASE_URL` (required; throws if missing),
  `PORT`, `NODE_ENV`.
- **Deployed**: https://graffiti-tezy.onrender.com/ (Docker multi-stage build, `Dockerfile`).

> ⚠️ `.env` is gitignored but currently contains a real MongoDB Atlas credential. Rotate it before
> any public sharing; never commit secrets.

## Where things live

```
server.js                 # Entry point. Express + WebSocketExpress; dev: vite middleware + ssrLoadModule
server/app.ts             # Express app: Hocuspocus server (with Mongo persistence), /join WS route,
                          #   react-router request handler. Exposes `app` (also used by dev HMR).
socket/piece.ts           # websocket-express Router; accepts WS at /join and hands to Hocuspocus
database/schema.ts        # Mongoose Piece schema: { title, yDoc: Buffer, timestamps }
database/context.ts       # AsyncLocalStorage<Connection> — `DatabaseContext.run(client, fn)`, `getModel()`
database/controllers/     # Raw mongoose ops (createPiece, getPieceById, ...)
database/services/        # `piece` service object (Service<Piece> CRUD interface)
app/routes/_index.tsx     # Home: form → action creates Piece → redirect /piece/:id
app/routes/piece.$id.tsx  # Editor route. Provider nesting: YProvider → ToolProvider → UI
app/context/YContext.tsx  # HocuspocusProvider setup + Y hooks (useYDoc/useYArray/useYMap/useObserve)
app/context/ToolContext.tsx # Active tool instance (React state), default = PaintBrush
app/engine/               # Framework-agnostic drawing engine (NO React, NO DOM)
  core/Viewport.ts        # pixi-viewport subclass (plugin flags + event props)
  core/Layer.ts           # Trivial Container subclass (pixi extend registration)
  decorators/GProperty.ts # Metadata decorator for tool properties → auto-rendered UI controls
  tools/Tool.ts           # Abstract Tool: pointer handlers, Yjs transaction protocol
  tools/Brush.ts          # color/radius GProperties
  tools/PaintBrush.ts     # Stroke tool (moveTo/lineTo/circle PathInstructions)
  tools/Eraser.ts         # Erase tool (blendMode "erase")
app/components/
  canvas/Canvas.tsx       # pixi Application + Viewport + Artboard; pointer events → active tool; undo keys
  artboard/Artboard.tsx   # Renders one Graphics per entry in Yjs `history` array (registry dispatch)
  viewport/Viewport.tsx   # <pixiViewport> wrapper
  toolbar/Toolbar.tsx     # Tool buttons + shortcuts
  details/DetailsPanel.tsx# Auto-generated property panel from GProperty metadata (draggable)
  property/               # Color (react-colorful + Popover), Number (shadcn Input)
  tool/                   # ToolDefinition registry: engine class + pixi Renderer + icon + shortcut
  ui/                     # shadcn components
app/hooks/useKeys.ts      # useKeyPress(["ctrl+z", "b", ...]) combinations
app/types.ts              # ToolConfig / ToolDefinition contracts (engine ↔ UI bridge)
```

## The mental model (read this before touching the editor)

1. **Everything drawn is Yjs CRDT state, synced via Hocuspocus over `/join`.** One `Y.Doc` per
   piece, identified by the piece's Mongo `_id` (used as the Hocuspocus document `name`).
2. **The Y.Doc has two top-level arrays:**
   - `history`: `Y.Array<ToolConfig>` — one snapshot per stroke/operation. Index = stroke index.
   - `instructions`: `Y.Array<Y.Array<PathInstruction>>` — `instructions[i]` is the geometry of
     stroke `i` (a Pixi `PathInstruction[]` serialized as Yjs array items).
   Full details in `docs/ARCHITECTURE.md` § "Yjs data model".
3. **A stroke lifecycle** (in `Tool` subclasses): `onPointerDown` → `beginTransaction` (one Yjs
   transaction pushing config to `history` + a fresh instructions array to `instructions`, with
   origin = `doc.clientID`) → `onPointerMove` pushes `lineTo` instructions → `onPointerUp` →
   `endTransaction` (discards the local instructions buffer).
4. **Rendering is derived state.** `Artboard` maps `history.toArray()` → `registry[config.id]` →
   a `Renderer` component that draws `instructions` into a Pixi `Graphics` via `GraphicsPath`.
   There is no imperative scene graph; React re-renders from Yjs observations
   (`useObserve` → `useRedraw` counter).
5. **Tool definitions are the extension point.** To add a tool, create:
   - Engine class in `app/engine/tools/` (extends `Tool` or `Brush`, uses `@GProperty` for tunable
     props, emits `PathInstruction`s), and
   - A `ToolDefinition` in `app/components/tool/` (id, name, defaultConfig, shortcut, Icon,
     Renderer, Engine), then register the Renderer in `Artboard.tsx`'s `registry` and add a
     `<ToolButton>` in `Toolbar.tsx`.
   `details/MAGMA-CLONE.md` has a step-by-step.

## Conventions

- Path alias `~/` → `app/`. Server-side imports also use bare paths resolved via `baseUrl`
  (`database/...`, `socket/...`) — do not change how these resolve without updating both tsconfigs.
- Engine code (`app/engine/`) must stay free of React/DOM imports (it is imported by renderer
  modules but must remain usable headlessly).
- Strict TS; `verbatimModuleSyntax` is on — use `import type` for type-only imports.
- Prettier: printWidth 120 (no other config). UI: shadcn/ui + Tailwind v4 oklch CSS variables in
  `app/app.css`; custom font utility `font-graffiti`.
- Pixi custom elements are registered with `extend()` at module scope
  (`Viewport`, `Layer`, `Graphics`, `RenderTexture`, `Container`). JSX elements like
  `<pixiGraphics>` are typed via `app/global.d.ts` module augmentation.
- Keyboard combos are lowercase modifier-prefixed strings matched by `useKeyPress`
  (e.g. `"b"`, `"e"`, `"ctrl+z"`, `"ctrl+shift+z"`, `" "`).

## Known gotchas / latent bugs (fix-or-avoid list)

- `useObserve` now has a proper deps array and per-kind cleanup (the old missing-deps / missing-`break` bugs are fixed).
- Re-render strategy is a global `useState` counter per observed object. Layer painting is
  incremental (append-only replay onto RenderTextures, full rebuild on reorder/delete) — profile
  before 10k-stroke targets.
- Schema v2 replaced `history`/`instructions` with `meta`/`layers`/`layerOrder`/`strokes` +
  `stroke:<id>` arrays. Strokes grow unbounded; there is no compaction/GC. `ensureSchema` migrates
  legacy docs on sync (origin `"schema"` so undo never captures it).
- `UndoManager.trackedOrigins` is local `clientID` only ⇒ **remote users' strokes cannot be undone
  locally** (likely intentional). Undo/redo is per-client view.
- Eraser is a raster op: geometry painted with `blendMode: "erase"`, composited destination-out
  against the **active layer's own** RenderTexture only.
- Eraser/PaintBrush share `StrokeTool` (freehand lifecycle); `Brush` = + color, `RadiusTool` =
  radius-only. New pen-like tools extend `StrokeTool`.
- Pixi 8.13 `renderer.render` takes a single options object `({ container, target, clear })` —
  do not use the old two-arg form (see `app/engine/brush/painter.ts`).
- `Canvas.tsx` reads `window.innerWidth` at render — SSR-unsafe if this component ever renders on
  the server (currently safe because the piece route's canvas only mounts client-side... actually it
  IS SSR-rendered: keep an eye on this; guard with `canUseDOM` from `app/client/utils.ts` if SSR
  errors appear).
- `app.screen` is used as the default Artboard `hitArea`, then replaced by the live viewport
  `hitArea` after each pan/zoom end (`onMovedEnd`) — infinite-canvas pattern. Preserve this if
  changing canvas sizing.
- Space key switches Artboard `eventMode` to `"none"` so pixi-viewport can pan; drawing tools rely
  on `Tool.isPointerDown` / `Tool.isPointerOver` **statics** (shared global state, not per-instance).
- `store` hook in Hocuspocus Database extension persists the whole `yDoc` Buffer and is not awaited
  by `piece.update` (fire-and-forget promise). Add debouncing/awaiting if data loss matters.
- Storybook is configured (`app/stories/**` glob — directory doesn't exist yet) with vitest browser
  mode + playwright; treat as scaffolding.

## Working style for agents

- Prefer small, surgical edits; this codebase is small (~2k LOC) — read the whole relevant
  subsystem before changing cross-cutting behavior (Yjs protocol changes affect engine + renderers
  + persistence + undo simultaneously).
- Any change to the Yjs document shape is a **migration concern**: existing persisted docs in Mongo
  must stay readable. Version the doc or migrate on read if you change `history`/`instructions`.
- Verify with `npm run typecheck` after changes; run the app (`npm run dev`) and test two browser
  tabs against the same `/piece/:id` to validate collaboration behavior.

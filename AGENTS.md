# AGENTS.md — Graffiti (Magma clone)

Collaborative browser painting app (clone of Magma/Aggie.io: layers, pressure brushes, references, multiplayer). Read `docs/ARCHITECTURE.md` before non-trivial changes.

## Stack & runtime

React Router 7 (SSR, flat routes) + Express 5 + `websocket-express` + Hocuspocus (Yjs server) + MongoDB (mongoose) + PixiJS 8 / `@pixi/react` / `pixi-viewport` + Tailwind v4 + shadcn/ui (new-york). Node 20, ESM, TS strict, `experimentalDecorators` (`@GProperty`). Storybook 9 + Vitest browser mode configured but unused.

## Commands

- `npm run dev` — Vite HMR :5173, API/WS :3000
- `npm run build` — `react-router build` → `build/client` + `build/server`
- `npm start` — prod `node server.js`, port `$PORT` else 3000
- `npm run typecheck` — `react-router typegen && tsc -b`
- `npm test` — `vitest run` (node env, `app/**/*.test.ts`). Pure-logic engine tests, no Pixi runtime. Run after engine changes. No lint, no CI.

## Env & deploy

`.env` (dotenv in `server.js`): `DATABASE_URL` (required, throws), `PORT`, `NODE_ENV`.
⚠️ `.env` is gitignored but holds a real Mongo Atlas credential — rotate before public sharing; never commit secrets.
Deployed: https://graffiti-tezy.onrender.com/ (Docker multi-stage, `Dockerfile`).

## Layout

- `server.js` — entry: Express + WebSocketExpress; dev vite middleware + ssrLoadModule
- `server/app.ts` — Express app: Hocuspocus server (Mongo persistence), `/join` WS, RR handler; exports `app`
- `socket/piece.ts` — WS router → Hocuspocus at `/join`
- `database/` — `schema.ts` (Piece: title, yDoc Buffer), `context.ts` (AsyncLocalStorage), `controllers/` (raw mongoose), `services/` (piece CRUD)
- `app/routes/` — `_index.tsx` (form → create Piece → redirect), `piece.$id.tsx` (editor; YProvider → ToolProvider → UI)
- `app/context/` — `YContext.tsx` (HocuspocusProvider + useYDoc/useYArray/useYMap/useObserve), `ToolContext.tsx` (active tool, default PaintBrush)
- `app/engine/` — framework-agnostic drawing engine (NO React/DOM): `core/Viewport.ts` (pixi-viewport subclass), `core/Layer.ts` (Container subclass), `decorators/GProperty.ts` (metadata → auto UI), `tools/` (`Tool.ts` abstract + pointer/Yjs-txn protocol, `Brush.ts` color/radius, `PaintBrush.ts` stroke, `Eraser.ts` erase blendMode)
- `app/components/` — `canvas/Canvas.tsx` (pixi App + Viewport + Artboard, pointer→tool, undo keys), `artboard/Artboard.tsx` (registry dispatch → Graphics), `viewport/`, `toolbar/`, `details/DetailsPanel.tsx` (GProperty-driven), `property/`, `tool/` (ToolDefinition registry), `ui/` (shadcn)
- `app/hooks/useKeys.ts` — useKeyPress combos; `app/types.ts` — ToolConfig/ToolDefinition

## Mental model

1. Everything drawn is Yjs CRDT, synced via Hocuspocus over `/join`. One `Y.Doc` per piece (Mongo `_id` = doc `name`).
2. Logical shape: per-stroke config snapshot + geometry array (`history`/`instructions`). **On-disk is schema v2**: `meta`/`layers`/`layerOrder`/`strokes` + per-stroke `stroke:<id>` arrays (details in ARCHITECTURE.md). Strokes grow unbounded — no compaction/GC.
3. Stroke lifecycle: `onPointerDown` → `beginTransaction` (push config + fresh geometry array, origin = `doc.clientID`) → `onPointerMove` pushes `lineTo` → `onPointerUp` → `endTransaction` (discard local buffer).
4. Rendering is derived: entries → `registry[config.id]` → `Renderer` draws geometry into Pixi `Graphics` via `GraphicsPath`. No imperative scene graph; `useObserve` → redraw counter.
5. Add a tool = engine class (`app/engine/tools/`, extends `Tool`/`Brush`/`StrokeTool`, `@GProperty` props, emits `PathInstruction`s) + `ToolDefinition` (`app/components/tool/`: id, name, defaultConfig, shortcut, Icon, Renderer, Engine) + register Renderer in `Artboard.tsx` + `<ToolButton>` in `Toolbar.tsx`.

## Conventions

- `~/` → `app/`; server uses bare paths via `baseUrl` (`database/...`, `socket/...`) — keep both tsconfigs in sync.
- `app/engine/` must stay React/DOM-free (headless).
- `verbatimModuleSyntax`: `import type` for types.
- Prettier printWidth 120. shadcn/ui + Tailwind v4 oklch vars in `app/app.css`; `font-graffiti`.
- Pixi custom elements via `extend()` at module scope (Viewport, Layer, Graphics, RenderTexture, Container); JSX typed in `app/global.d.ts`.
- `useKeyPress` combos: lowercase, modifier-prefixed (`"b"`, `"ctrl+z"`, `"ctrl+shift+z"`, `" "`).

## Gotchas (fix-or-avoid)

- `UndoManager.trackedOrigins` = local clientID only ⇒ can't undo remote strokes locally (per-client view, likely intentional).
- Eraser: raster op, `blendMode "erase"`, composited destination-out against the **active layer's own** RenderTexture only.
- Eraser/PaintBrush share `StrokeTool`; `Brush` = +color, `RadiusTool` = radius-only. Pen-like tools extend `StrokeTool`.
- Pixi 8.13 `renderer.render({ container, target, clear })` — single object arg, not two-arg (see `app/engine/brush/painter.ts`).
- `Canvas.tsx` reads `window.innerWidth` at render — SSR-unsafe; it IS SSR-rendered, so guard with `canUseDOM` (`app/client/utils.ts`) if SSR errors appear.
- `app.screen` = default Artboard `hitArea`, replaced by live viewport `hitArea` after pan/zoom (`onMovedEnd`) — infinite-canvas pattern; preserve when resizing.
- Space key sets Artboard `eventMode: "none"` for viewport pan; tools rely on `Tool.isPointerDown`/`isPointerOver` **statics** (global, not per-instance).
- Hocuspocus `store` hook persists whole yDoc Buffer, not awaited by `piece.update` (fire-and-forget) — add debounce/await if data loss matters.
- Layer painting: incremental append-only replay onto RenderTextures, full rebuild on reorder/delete. Profile before 10k strokes.
- `useObserve` has proper deps + per-kind cleanup (old bugs fixed).
- Storybook (`app/stories/**` glob, dir absent) + vitest browser mode + playwright = scaffolding only.

## Working style

- Small surgical edits (~2k LOC); read the whole relevant subsystem before cross-cutting changes (Yjs protocol changes hit engine + renderers + persistence + undo at once).
- Yjs doc-shape changes are **migration concerns** — existing Mongo docs must stay readable; version or migrate on read.
- Verify: `npm run typecheck`; test two tabs on the same `/piece/:id` for collaboration.
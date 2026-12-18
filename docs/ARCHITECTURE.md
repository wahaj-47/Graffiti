# Architecture — Graffiti

Complete system design reference. Companion to `AGENTS.md` (quick facts) and `MAGMA-CLONE.md`
(target product).

> **⚠️ Partially outdated.** Sections 2 and 4 describe the pre-schema-v2 model (`history` /
> `instructions` arrays) and stale details (the `useObserve` bugs, `<pixiLayer>`, the default
> `hitArea` note) that no longer match the code. Schema v2 uses `meta` / `layers` / `layerOrder` /
> `strokes` + `stroke:<id>` arrays — see `AGENTS.md` and `app/engine/schema.ts` for the current
> model. The topology, persistence, hooks, and tool-system sections below are still accurate.

## 1. Topology

```
Browser (React + PixiJS)                         Node server (single process)
┌───────────────────────────────┐                ┌──────────────────────────────────────┐
│ React Router 7 (SSR + hydration)│   HTTP       │ server.js (entry)                    │
│  /            home (create)   │◄──────────────►│  ├─ dev: vite middleware + ssrLoad- │
│  /piece/:id  editor           │                │  │      Module("./server/app.ts")    │
│    YProvider ─ Hocuspocus-    │   WS /join     │  └─ prod: express serves build/      │
│      Provider (y-websocket     │◄──────────────►│ server/app.ts (the express app)      │
│      compatible protocol)      │                │  ├─ Hocuspocus server + Database ext │
│    ToolProvider (active tool)  │                │  ├─ /join → socket/piece.ts router   │
│    Canvas → pixi Viewport →    │                │  └─ react-router requestHandler      │
│      Artboard → per-stroke     │                │       loadContext = { piece service } │
│      Graphics renderers        │                └──────────────┬───────────────────────┘
└───────────────────────────────┘                               │ mongoose
                                                                 ▼
                                                        MongoDB: pieces { title, yDoc: Buffer }
```

Single Express process serves HTTP (React Router SSR), static assets, and WebSockets.
`WebSocketExpress` (`websocket-express`) wraps Express and mounts both `app.useHTTP(...)` middleware
and `Router`s with `.ws()` handlers on the same `http.Server`.

### Server startup

- `server.js` (root): loads `.env`, builds a `WebSocketExpress`, and in dev creates a Vite server in
  middleware mode, loading the app via `viteDevServer.ssrLoadModule("./server/app.ts")` per request
  (so `server/app.ts` edits hot-reload; note **client** HMR comes from vite middleware). Production
  serves `build/client` + imports `build/server/index.js`.
- `server/app.ts`:
  - Throws if `DATABASE_URL` missing. Creates a dedicated mongoose **Connection** (not the default
    connection) and registers the `Piece` model.
  - The connection is propagated through `DatabaseContext` (`AsyncLocalStorage`) via
    `app.use((_, __, next) => DatabaseContext.run(client, next))` and inside Hocuspocus
    `Database.fetch/store` callbacks. Controllers call `getModel("Piece")` — never import a model
    directly.
  - Hocuspocus instance `piece:hocuspocus` with the `@hocuspocus/extension-database` persistence
    (see §3).
  - `app.use("/join", pieceRouter(hocuspocus))` — the WS endpoint. `socket/piece.ts` accepts the
    raw socket via `res.accept()` and calls `hocuspocus.handleConnection(websocket, req)`.
  - Falls through to `createRequestHandler` from `@react-router/express`, injecting
    `{ piece }` (the CRUD service) as the load context used by route actions.

### Build layout notes

- Two TS project references: `tsconfig.node.json` (server.js, vite.config.ts) and
  `tsconfig.vite.json` (everything under app/, database/, server/, socket/, generated
  `.react-router/types`). Root `tsconfig.json` sets shared options incl. `paths: {"~/*": ["./app/*"]}`
  and `experimentalDecorators`.
- `vite.config.ts`: SSR build input is `./server/app.ts` (rollupOptions when `isSsrBuild`),
  plugins: tailwindcss v4, tsconfigPaths, reactRouter. `ssr.noExternal: ["pixi-viewport"]`.
- `react-router.config.ts`: `ssr: true` (full SSR, not SPA mode). Routes come from
  `@react-router/fs-routes` `flatRoutes()`.

## 2. Client architecture

### Provider stack (route `/piece/:id` → `app/routes/piece.$id.tsx`)

```
YProvider(path="/join", name=pieceId)     // owns HocuspocusProvider + Y.Doc + UndoManager
  ToolProvider                            // active Tool instance (useState), default PaintBrush
    Toolbar (absolute, left)
    DetailsPanel (absolute, top-right, draggable)
    Canvas (full-window pixi)
```

### `YContext.tsx` — Yjs integration

- On mount: derive `wss?://host/join`, construct `HocuspocusProvider({ url, name })`. The document
  name **is** the Mongo piece id; the server maps `documentName` → piece row.
- Creates an `UndoManager` over `provider.document` with
  `trackedOrigins: new Set([doc.clientID])` — only local-origin ops are undoable.
  `captureTimeout: 100` ms groups rapid ops (stroke points) into single undo units.
- Provider lives in `useState`; children render only once connected context exists (returns
  `null` until then — "fail fast if provider isn't ready").
- Hooks:
  - `useYDoc()`, `useYProvider()`, `useUndoManger()` (typo intentional).
  - `useYArray<T>(name, kind)` / `useYMap<T>(name, kind)` — memoized `doc.getArray/getMap(name)`
    + `useObserve`. `kind: "deep" | "shallow" | "none"` selects
    `observeDeep`/`observe`/nothing.
  - `useObserve(object, kind)` — attaches observer that bumps a `useState` counter (`useRedraw`) to
    force re-render. ⚠️ No effect dep array (reattaches every render); `"shallow"` missing `break`.
  - Renderers of individual strokes use `useYArray("history"/"instructions", "none")` for cheap
    reads and call `useObserve(instructions, "deep")` manually, scoping re-renders to that stroke.

### Rendering pipeline (PixiJS 8)

```
<Application>                       // @pixi/react; resizeTo=window, backgroundAlpha 0
  <pixiViewport drag pinch wheel decelerate onMovedEnd>
                                          // engine/core/Viewport: pixi-viewport subclass whose
                                          // constructor takes plugin booleans + callback props and
                                          // wires them to pixi-viewport events.
                                          // drag configured with { mouseButtons:"left", keyToPress:["Space"] }
    <pixiContainer eventMode hitArea>  // Artboard: eventMode toggles "static" ⇄ "none" on Space
      <pixiLayer>                    // engine/core/Layer (Container subclass, extend()-registered)
        {history.toArray().map((cmd,i) => <registry[cmd.id] index={i}/>)}
          // PaintBrush.Renderer / Eraser.Renderer:
          //   config  = history.get(i)             (Yjs, observed "none")
          //   instrs  = instructions.get(i)        (Yjs, observed deep)
          //   path    = new GraphicsPath(instrs.toArray())
          //   <pixiGraphics draw={g => g.clear(); g.path(path).stroke({width: radius, color, cap/join round}); cullable/>
          //   Eraser additionally sets g.blendMode = "erase"
```

Key behaviors:

- **Infinite canvas**: `Artboard` defaults `hitArea` to `app.screen`; on `onMovedEnd` (viewport pan/
  zoom settle) it sets `artboard.hitArea = viewport.hitArea`, so hit testing follows the visible
  region. Pointer coordinates come from `e.getLocalPosition(e.target, e.global)` — i.e. world space.
- **Pan vs draw**: viewport drag activates on **Space**; `Artboard` sets its `eventMode` to `"none"`
  while Space is held (`useKeyPress([" "], down, up)`) so events pass through to the viewport.
- **Undo/redo**: `Ctrl+Z` / `Ctrl+Shift+Z` in `Canvas.tsx` call `undoManager.undo()/redo()`.
- **Pointer → tool**: `Canvas` forwards every `FederatedPointerEvent` to the active tool instance's
  methods of the same name. `Tool` tracks two **static** flags, `Tool.isPointerDown` /
  `Tool.isPointerOver`, used to gate `onPointerMove` handling.

### Tool system (the core abstraction)

**Engine side** (`app/engine/tools/`):

- `Tool<T extends ToolConfig>` (abstract): holds `doc`, `config`, a scratch `instructions` Y.Array,
  and a `Set<Listener>` for React subscriptions. API:
  - `subscribe(fn)` / `broadcast()` — external-store pattern; consumed by `DetailsPanel` via
    `useSyncExternalStore(tool.subscribe.bind(tool), get)`.
  - `getConfig()/setConfig()` — `getConfig()` stamps `id` onto the config snapshot.
  - `beginTransaction(e)` — one `doc.transact` pushing `[configSnapshot]` to `history` and
    `[new Array]` to `instructions`, origin = `doc.clientID` (marks local ops for UndoManager).
  - `transact(instructions)` — push a batch of `PathInstruction`s into the scratch array (also
    origin-tagged).
  - `endTransaction()` — drop the scratch array (the pushed one lives in `instructions`).
  - Pointer event surface: `onPointerDown/Up/UpOutside/Move/Over/Out/Enter/Leave/Cancel/Tap` —
    all no-ops or flag updates in the base class; tools override.
- `Brush<T>`: adds `color` + `radius` as `@GProperty`-decorated accessors over `config`, each
  setter calling `broadcast()` so the properties UI re-renders.
- `PaintBrush` (id `"paint-brush"`): down → `moveTo(x,y)`; move (if pointer down && over) →
  `lineTo(x,y)`; up/leave-outside → end; enter-while-drawing → new `moveTo`; tap → `circle(x, y,
  radius/64)`.
- `Eraser` (id `"eraser-tool"`): identical stroke logic (should share code with PaintBrush —
  duplication noted in AGENTS.md); differs only in rendering (`blendMode = "erase"`) and config
  (radius only).

**UI side** (`app/components/tool/*.tsx`) — `ToolDefinition<T>` per tool
(`app/types.ts`): `{ id, name, defaultConfig, shortcut, Icon (lucide), Renderer (pixi component),
Engine (ctor) }`. This is the single registry object consumed by Toolbar (button + shortcut) and by
Artboard's `registry` map (`id → Renderer`).

**Property metadata** (`@GProperty`, `app/engine/decorators/GProperty.ts`): a legacy-style decorator
that appends `{ propertyKey, type: "number"|"color", label, get, set }` to a static `GProps` array
on the class constructor. `getGProps(instance)` returns bound accessors. `DetailsPanel` renders one
control per GProperty (`Number` or `Color` component), wired through `useSyncExternalStore`.
**Adding a tunable tool property = add a decorated accessor; the panel updates automatically.**

Note: config is snapshotted into `history` at stroke start, so **later color/radius changes do not
retroactively restyle existing strokes** — but *live* changes during an in-flight stroke also don't
apply, because renderers read the snapshot, not the live tool. (The engine writes only geometry
after `beginTransaction`.)

## 3. Persistence

- Mongo collection via schema `Piece { title: String required, yDoc: Buffer (default empty),
  timestamps }`. The **entire Y.Doc state vector-encoded update** is stored as one Buffer per piece.
- Hocuspocus `Database` extension:
  - `fetch({ documentName })`: guard `client.readyState === 1` (connected), run in
    `DatabaseContext`, `piece.read(documentName)`, return `yDoc` (null if empty).
  - `store({ documentName, state })`: `piece.update(documentName, { yDoc: state })` (not awaited —
    fire-and-forget; Hocuspocus debounces store calls).
- CRUD plumbing: `database/controllers/Piece.ts` (mongoose ops) → `database/services/Piece.ts`
  (assembles a `Service<Piece>` object, default-exports `piece`) → injected into React Router via
  `getLoadContext()` and used by the `_index` route action (`piece.create({ title })`).
- Consequence: **document state = binary blob, not queryable**. Per-stroke or per-layer querying
  (thumbnails, selective loading) requires changing this model — see MAGMA-CLONE.md.

## 4. Client data flow summary (one stroke, end to end)

1. User selects Paint Brush (Toolbar click or `b`): `ToolProvider.setTool(new PaintBrush(doc,
   defaultConfig))`.
2. Pointer down on Artboard → `Canvas.onPointerDown` → `tool.onPointerDown` → `beginTransaction`:
   Yjs transaction pushes `{id:"paint-brush", color:"#ffffff", radius:10}` to `history` and a fresh
   `Y.Array` to `instructions` (both tagged with local clientID).
3. `Artboard` observes `history` deeply → re-render → mounts `PaintBrush.Renderer index=N`
   (`<pixiGraphics>`, empty path).
4. Pointer moves → `transact([lineTo])` per event → renderer's `useObserve(instructions, "deep")`
   fires → `useRedraw` bumps → `draw` callback identity unchanged but `path` rebuilt? (path is
   rebuilt on each render from `instructions.toArray()`; `draw` is memoized on `[path]`) →
   `g.clear(); g.path(path).stroke(...)` redraws that stroke's Graphics.
5. Pointer up → `endTransaction`. Hocuspocus syncs updates to server + other clients; server
   debounces a full-doc `store` to Mongo.
6. `Ctrl+Z`: UndoManager (local origin only) deletes the two Yjs inserts → history shortens →
   renderer unmounts.

## 5. Hooks & utilities

- `useKeyPress(combinations, onKeyDown, onKeyUp?, node?)`: builds `"ctrl+shift+alt+meta+key"`
  strings (modifiers in that order, key lowercased) and matches against combinations. Attached to
  `document` (or optional node). Callbacks kept fresh via refs.
- `useDraggable`: window pointer-event drag; returns `{ transform: {x,y}, listeners: {onPointerDown} }`
  — used to make DetailsPanel floatable. (Commit "Persist drag position" claims persistence but
  current code keeps position in component state only — verify before relying on it.)
- `cn()` (clsx + tailwind-merge) in `app/lib/utils.ts`; `canUseDOM` in `app/client/utils.ts`.
- Custom font: `public/fonts/don-graffiti.otf`, exposed as `--font-graffiti` → `font-graffiti`
  utility (Tailwind v4 `@theme inline` in `app/app.css`).
- Theming: shadcn/ui CSS variables (oklch) with `:root` + `.dark` blocks; `@custom-variant dark`
  matches `.dark` class (no theme switcher implemented yet).

## 6. Testing / quality status

- `npm test` (Vitest, node environment) covers the engine core: schema migration, brush geometry,
  flood fill, and every tool. `npm run typecheck` is the other gate. Storybook
  (`.storybook/`, `vite-sb.config.ts`) and Vitest browser mode (`@vitest/browser` + playwright
  shim in `vitest.shims.d.ts`) are configured; `app/stories/` doesn't exist; no lint, no CI config.

# Docked Workspace Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the free-floating draggable panels with a Photoshop-style docked workspace (dockview-react): fixed top bar, left tool column, right panel column, center canvas — every panel dockable and re-arrangeable, layout persisted per browser.

**Architecture:** The piece route renders a fixed `TopBar` header above a client-only `DockLayout` (dockview-react). The four panels become plain-content dockview panel components; the canvas becomes a dock panel that resizes to its container via ResizeObserver, with the three DOM overlays anchored inside it. Layout persists as dockview serialization JSON in localStorage.

**Tech Stack:** React 19, React Router 7 (SSR), dockview-react 8.11.1, PixiJS 8 / @pixi/react, Tailwind v4, vitest (node env, `app/**/*.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-16-dock-layout-design.md`

## Global Constraints

- Node 20, ESM, TypeScript strict + `verbatimModuleSyntax` — use `import type` for type-only imports.
- `app/engine/**` stays React/DOM-free — this plan does not touch it.
- No Yjs doc-shape changes; sync, persistence, and undo behavior untouched.
- Prettier printWidth 120.
- `npm run typecheck` and `npm test` must pass before every commit.
- dockview-react pinned `^8.11.1` (React 19 peer support verified on npm; package imports cleanly in Node without DOM — SSR-safe to import).

## Review Focus

1. Stored layout missing or corrupt at load → default layout must render, no crash. Pinned by the persistence tests in Task 3.
2. SSR/hydration: the server must not run dockview, and the first client render must match server HTML. Not unit-testable in node env; pinned by Task 4 smoke step 1 (server HTML contains only the placeholder shell; no hydration errors in console).
3. Canvas must follow panel/container resize, not the window. ResizeObserver in Task 2; pinned by Task 4 smoke step 4.
4. Overlays (cursors, references, comment pins) must be anchored to the canvas area after any re-dock. Anchoring in Task 2; pinned by Task 4 smoke step 5.
5. Known limitation (approved scope has no Window menu): a panel closed via its tab context menu cannot be re-added without clearing `graffiti-dockview-layout`. Flag to the human if unacceptable — a reset control is new scope.

---

### Task 1: Strip floating chrome from panels

**Files:**
- Modify: `app/components/details/DetailsPanel.tsx`
- Modify: `app/components/layers/LayerPanel.tsx`
- Modify: `app/components/chat/ChatPanel.tsx`
- Modify: `app/components/toolbar/Toolbar.tsx`
- Delete: `app/hooks/useDraggable.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: the four panel components keep their signatures (`export function DetailsPanel()` etc., no props) — Task 3 registers them as dockview components.

- [ ] **Step 1: DetailsPanel — remove drag chrome**

  - Remove imports: `useDraggable`, `GripVertical`, and `useRef` (keep `useState`/`useSyncExternalStore` — still used by `Property`/`Presets`).
  - Remove `const { transform, listeners } = useDraggable();` and the `style` object.
  - Outer wrapper `<div className="absolute top-2 right-2 space-y-2 bg-zinc-800 p-4 rounded-md" style={style}>` → `<div className="space-y-2 p-3">`.
  - Delete the inner header row (`<div className="flex justify-between"><h4>Properties</h4><GripVertical ... /></div>`) and the `<Separator>` directly after it — the dockview header renders the title.
  - Keep the property list, the second `Separator`, and `Presets` untouched.

- [ ] **Step 2: LayerPanel — same treatment**

  - Remove `useDraggable` + `GripVertical` imports, `transform`/`listeners`/`style`.
  - Wrapper `<div className="absolute bottom-2 left-2 w-56 bg-zinc-800 rounded-md p-3 space-y-2" style={style}>` → `<div className="space-y-2 p-3">`.
  - Header row: delete `<h4>Layers</h4>` and the grip; keep the add-layer button right-aligned: `<div className="flex justify-end">` wrapping the existing `PlusIcon` button (keep its title/aria-label/onClick).
  - Layer rows unchanged.

- [ ] **Step 3: ChatPanel — same treatment**

  - Remove `useDraggable` + `GripVertical` imports, `transform`/`listeners`/`style`.
  - Wrapper → `<div className="space-y-2 p-3">`.
  - Delete the inner `<div className="flex justify-between"><h4>Chat</h4><GripVertical ... /></div>` row. Message list and form unchanged.

- [ ] **Step 4: Toolbar — remove floating positioning**

  - Wrapper `<div className="absolute m-2 flex flex-col">` → `<div className="flex h-full flex-col items-center gap-1 p-1">`.
  - `ToolButton` unchanged.

- [ ] **Step 5: Delete `app/hooks/useDraggable.ts`** (no consumers remain after Steps 1–3).

- [ ] **Step 6: Verify**

  - `grep -rn "useDraggable\|GripVertical" app/` → no matches.
  - `npm run typecheck` → passes. `npm test` → passes.
  - Note: the app looks visually wrong until Task 4 (panels stack in normal flow). Expected mid-plan state; commit anyway.

- [ ] **Step 7: Commit**

```bash
git add app/components/details/DetailsPanel.tsx app/components/layers/LayerPanel.tsx app/components/chat/ChatPanel.tsx app/components/toolbar/Toolbar.tsx
git rm app/hooks/useDraggable.ts
git commit -m "feat(ui): strip floating chrome from panels, remove useDraggable"
```

---

### Task 2: Canvas container sizing + CanvasPanel

**Files:**
- Modify: `app/components/canvas/Canvas.tsx`
- Create: `app/components/canvas/CanvasPanel.tsx`

**Interfaces:**
- Consumes: existing `Canvas` (props-free) — this task gives it optional sizing props.
- Produces: `export function Canvas({ width, height }: { width?: number; height?: number })` in `Canvas.tsx`; `export function CanvasPanel()` (no props) in `CanvasPanel.tsx` — Task 3 registers it as the `canvas` dock component. CanvasPanel renders `PresenceOverlay`, `ReferenceOverlay`, `CommentOverlay` inside a relative full-size wrapper.

- [ ] **Step 1: Canvas.tsx — sizing via props**

  - Signature: `export function Canvas({ width, height }: { width?: number; height?: number })`.
  - On `<Application ...>`: `width={width ?? 1280}`, `height={height ?? 720}`. Remove the `resizeTo` prop and the `canUseDOM` import (no longer used).

- [ ] **Step 2: Create `app/components/canvas/CanvasPanel.tsx`**

```tsx
import { useEffect, useRef, useState } from "react";
import { Canvas } from "./Canvas";
import { PresenceOverlay } from "~/components/presence/PresenceOverlay";
import { ReferenceOverlay } from "~/components/references/ReferenceOverlay";
import { CommentOverlay } from "~/components/comments/CommentOverlay";

/** Dock panel content for the canvas: sizes the Pixi app to the panel and anchors DOM overlays to the canvas area. */
export function CanvasPanel() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1280, height: 720 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      <Canvas width={size.width} height={size.height} />
      <PresenceOverlay />
      <ReferenceOverlay />
      <CommentOverlay />
    </div>
  );
}
```

- [ ] **Step 3: Verify**

  - `npm run typecheck` → passes. (`CanvasPanel` is not mounted anywhere yet; overlays still render at the route root — no behavior change yet.)

- [ ] **Step 4: Commit**

```bash
git add app/components/canvas/Canvas.tsx app/components/canvas/CanvasPanel.tsx
git commit -m "feat(canvas): container-sized canvas with anchored overlays"
```

---

### Task 3: Dock host + default layout + persistence

**Files:**
- Modify: `package.json`, `package-lock.json` (npm install)
- Modify: `app/app.css`
- Create: `app/components/dock/defaultPanels.ts`
- Create: `app/components/dock/persistence.ts`
- Create: `app/components/dock/DockLayout.tsx`
- Test: `app/components/dock/dock.test.ts`

**Interfaces:**
- Consumes: Task 1 panel components (`Toolbar`, `DetailsPanel`, `LayerPanel`, `ChatPanel`) and Task 2 `CanvasPanel` — all no-props components.
- Produces:
  - `defaultPanels.ts`: `DEFAULT_PANELS: AddPanelOptions[]`, `addDefaultPanels(api: Pick<DockviewApi, "addPanel">): void`
  - `persistence.ts`: `LAYOUT_STORAGE_KEY = "graffiti-dockview-layout"`, `loadLayout(): SerializedDockview | null`, `saveLayout(api: Pick<DockviewApi, "toJSON">): void`
  - `DockLayout.tsx`: `export function DockLayout()` (no props) — Task 4 mounts it.
  - Panel ids used in both `DEFAULT_PANELS` and the components registry: `canvas`, `tools`, `properties`, `layers`, `chat`.

- [ ] **Step 1: Install the dependency**

```bash
npm install dockview-react@8.11.1
```

Expect `"dockview-react": "^8.11.1"` in package.json.

- [ ] **Step 2: `app/app.css` — dockview styles + zinc theme overrides**

  - Add immediately after the `@import "tw-animate-css";` line: `@import "dockview-react/dist/styles/dockview.css";`
  - Append at the end of the file (after the tailwind imports so it wins same-specificity ties):

```css
/* dockview theme overrides — match the zinc/shadcn dark palette */
.dockview-theme-dark {
  --dv-group-view-background-color: #18181b;
  --dv-tabs-and-actions-container-background-color: #09090b;
  --dv-activegroup-visiblepanel-tab-background-color: #27272a;
  --dv-activegroup-visiblepanel-tab-color: #e4e4e7;
  --dv-activegroup-hiddenpanel-tab-background-color: #18181b;
  --dv-activegroup-hiddenpanel-tab-color: #71717a;
  --dv-inactivegroup-visiblepanel-tab-background-color: #09090b;
  --dv-inactivegroup-visiblepanel-tab-color: #52525b;
  --dv-inactivegroup-hiddenpanel-tab-background-color: #18181b;
  --dv-inactivegroup-hiddenpanel-tab-color: #52525b;
  --dv-sash-color: #27272a;
  --dv-active-sash-color: #3f3f46;
  --dv-tab-divider-color: #27272a;
  --dv-separator-border: #27272a;
  --dv-context-menu-background-color: #27272a;
  --dv-context-menu-color: #e4e4e7;
  --dv-icon-hover-background-color: #3f3f46;
  --dv-scrollbar-background-color: #27272a;
  --dv-border-radius: 0px;
  --dv-tab-border-radius: 0px;
}
```

  - Every variable name above is taken from `dockview-react/dist/styles/dockview.css` (v8.11.1). If one doesn't exist, drop that line — do not invent names.

- [ ] **Step 3: Write the failing test `app/components/dock/dock.test.ts`**

```ts
import { describe, expect, it, vi } from "vitest";
import type { AddPanelOptions, DockviewApi, SerializedDockview } from "dockview-react";
import { DEFAULT_PANELS, addDefaultPanels } from "./defaultPanels";
import { LAYOUT_STORAGE_KEY, loadLayout, saveLayout } from "./persistence";

function fakeApi() {
  const added: AddPanelOptions[] = [];
  const api = {
    addPanel: (options: AddPanelOptions) => added.push(options),
    toJSON: () => ({ marker: "layout" }) as unknown as SerializedDockview,
  };
  return { api, added };
}

describe("addDefaultPanels", () => {
  it("adds one panel per default definition, canvas first", () => {
    const { api, added } = fakeApi();
    addDefaultPanels(api as Pick<DockviewApi, "addPanel">);
    expect(added.map((p) => p.id)).toEqual(["canvas", "tools", "properties", "layers", "chat"]);
  });

  it("places tools left of the canvas and stacks the right column", () => {
    expect(DEFAULT_PANELS[0].position).toBeUndefined();
    expect(DEFAULT_PANELS[1].position).toEqual({ direction: "left" });
    expect(DEFAULT_PANELS[2].position).toEqual({ direction: "right" });
    expect(DEFAULT_PANELS[3].position).toEqual({ referencePanel: "properties", direction: "below" });
    expect(DEFAULT_PANELS[4].position).toEqual({ referencePanel: "layers", direction: "below" });
  });
});

describe("layout persistence", () => {
  it("round-trips the serialized layout through localStorage", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    const { api } = fakeApi();
    saveLayout(api as Pick<DockviewApi, "toJSON">);
    expect(store.has(LAYOUT_STORAGE_KEY)).toBe(true);
    expect(loadLayout()).toEqual({ marker: "layout" });
    vi.unstubAllGlobals();
  });

  it("returns null when nothing is stored or the stored JSON is corrupt", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    expect(loadLayout()).toBeNull();
    vi.stubGlobal("localStorage", { getItem: () => "{oops", setItem: () => {} });
    expect(loadLayout()).toBeNull();
    vi.unstubAllGlobals();
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run app/components/dock/dock.test.ts`
Expected: FAIL — `./defaultPanels` / `./persistence` not found.

- [ ] **Step 5: Implement `app/components/dock/defaultPanels.ts`**

```ts
import type { AddPanelOptions, DockviewApi } from "dockview-react";

/** Photoshop-style default arrangement: canvas fills the center, tools left, panels stacked right. */
export const DEFAULT_PANELS: AddPanelOptions[] = [
  { id: "canvas", component: "canvas", title: "Canvas" },
  { id: "tools", component: "tools", title: "Tools", position: { direction: "left" }, initialWidth: 52, inactive: true },
  {
    id: "properties",
    component: "properties",
    title: "Properties",
    position: { direction: "right" },
    initialWidth: 280,
    inactive: true,
  },
  {
    id: "layers",
    component: "layers",
    title: "Layers",
    position: { referencePanel: "properties", direction: "below" },
    inactive: true,
  },
  {
    id: "chat",
    component: "chat",
    title: "Chat",
    position: { referencePanel: "layers", direction: "below" },
    inactive: true,
  },
];

export function addDefaultPanels(api: Pick<DockviewApi, "addPanel">): void {
  for (const panel of DEFAULT_PANELS) {
    api.addPanel(panel);
  }
}
```

If the bare `AddPanelOptions` default generic trips typecheck, use `AddPanelOptions<Record<string, unknown>>[]` — the `params` field is never set here.

- [ ] **Step 6: Implement `app/components/dock/persistence.ts`**

```ts
import type { DockviewApi, SerializedDockview } from "dockview-react";

/** Per-browser dock layout. UI state only — never synced via Yjs. */
export const LAYOUT_STORAGE_KEY = "graffiti-dockview-layout";

export function loadLayout(): SerializedDockview | null {
  try {
    const raw = globalThis.localStorage?.getItem(LAYOUT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SerializedDockview) : null;
  } catch {
    return null;
  }
}

export function saveLayout(api: Pick<DockviewApi, "toJSON">): void {
  try {
    globalThis.localStorage?.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(api.toJSON()));
  } catch {
    // storage unavailable or full — keep the in-memory layout
  }
}
```

- [ ] **Step 7: Implement `app/components/dock/DockLayout.tsx`**

```tsx
import { DockviewReact, themeDark } from "dockview-react";
import type { DockviewReadyEvent, IDockviewPanelProps } from "dockview-react";
import { type FunctionComponent, useCallback, useEffect, useState } from "react";
import { Toolbar } from "~/components/toolbar/Toolbar";
import { DetailsPanel } from "~/components/details/DetailsPanel";
import { LayerPanel } from "~/components/layers/LayerPanel";
import { ChatPanel } from "~/components/chat/ChatPanel";
import { CanvasPanel } from "~/components/canvas/CanvasPanel";
import { addDefaultPanels } from "./defaultPanels";
import { loadLayout, saveLayout } from "./persistence";

const PANEL_COMPONENTS: Record<string, FunctionComponent<IDockviewPanelProps>> = {
  canvas: CanvasPanel,
  tools: Toolbar,
  properties: DetailsPanel,
  layers: LayerPanel,
  chat: ChatPanel,
};

/**
 * Dockview host for the editor shell. Client-only: the piece route is SSR-rendered,
 * so the first render (server and client) shows a placeholder and the dock mounts
 * after hydration.
 */
export function DockLayout() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const onReady = useCallback((event: DockviewReadyEvent) => {
    const { api } = event;
    const saved = loadLayout();
    if (saved) {
      api.fromJSON(saved);
    } else {
      addDefaultPanels(api);
    }
    api.onDidLayoutChange(() => saveLayout(api));
  }, []);

  if (!mounted) {
    return <div className="h-full w-full bg-zinc-900" />;
  }

  return <DockviewReact theme={themeDark} components={PANEL_COMPONENTS} onReady={onReady} />;
}
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `npx vitest run app/components/dock/dock.test.ts` → PASS.
Then `npm test` (all pass) and `npm run typecheck` (pass).

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json app/app.css app/components/dock/
git commit -m "feat(dock): dockview host with default layout and persisted arrangement"
```

---

### Task 4: Route restructure + fixed top bar + end-to-end verification

**Files:**
- Modify: `app/routes/piece.$id.tsx`
- Modify: `app/components/topbar/TopBar.tsx`

**Interfaces:**
- Consumes: `DockLayout` (Task 3), restyled `TopBar`.
- Produces: final route shell. Nothing downstream.

- [ ] **Step 1: TopBar — fixed header row instead of a floating absolute bar**

  - Root wrapper `<div className="absolute top-2 left-16 flex items-center gap-3 text-sm">` → `<div className="flex items-center gap-3 border-b border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm">`. No other TopBar changes.

- [ ] **Step 2: `piece.$id.tsx` — new shell**

  - Remove imports: `Toolbar`, `DetailsPanel`, `LayerPanel`, `ChatPanel`, `PresenceOverlay`, `ReferenceOverlay`, `CommentOverlay`. Add: `import { DockLayout } from "~/components/dock/DockLayout";`
  - Replace the inner shell inside `<div className="bg-zinc-900">` with:

```tsx
<div className="flex h-dvh flex-col bg-zinc-900">
  <TopBar />
  <div className="min-h-0 flex-1">
    <DockLayout />
  </div>
</div>
```

  - Keep the provider nesting (`YProvider → CanvasBridgeProvider → ViewportProvider → PresenceProvider → LayerProvider → ToolProvider`) exactly as-is.

- [ ] **Step 3: Verify**

  - `npm run typecheck` → passes. `npm test` → passes.

- [ ] **Step 4: Manual smoke test** (`npm run dev`; open two browser tabs on the same `/piece/:id`)

  1. Shell renders: full-width TopBar; left tool column; right column with Properties, Layers, Chat stacked; canvas center. No console errors — especially no hydration mismatch or dockview SSR warnings.
  2. Drag the Chat tab onto Properties → they tab together. Drag a sash → columns resize. Right-click a tab → maximize/float/collapse work.
  3. Reload the page → arrangement is restored (persisted layout).
  4. Resize the browser window → canvas follows the panel (ResizeObserver); click-drag still paints.
  5. Presence cursors and comment pins land correctly inside the canvas area; re-dock the canvas panel somewhere else and re-check.
  6. Collaboration unchanged: a stroke drawn in tab A appears in tab B; Ctrl+Z still undoes locally.

- [ ] **Step 5: Commit**

```bash
git add app/routes/piece.$id.tsx app/components/topbar/TopBar.tsx
git commit -m "feat(ui): docked Photoshop-style editor shell"
```

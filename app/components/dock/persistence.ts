import type { DockviewApi, SerializedDockview } from "dockview-react";

/**
 * Per-browser dock layout. UI state only — never synced via Yjs.
 * v3: the tools strip is now a locked, headerless group; layouts stored under
 * the v2 key restore the old resizable, closable tools panel, so bumping the
 * key forces the corrected defaults.
 */
export const LAYOUT_STORAGE_KEY = "graffiti-dockview-layout-v3";

/** Grid node of a serialized dock layout. The leaf's `data` is dockview's
 *  GroupPanelViewState, which dockview does not export, so it is read as a
 *  minimal structural type. */
type GridNode = { type?: string; data?: unknown };
type GroupState = { views?: string[] };
type StoredLayout = { panels?: Record<string, { component?: string }>; grid?: { root?: GridNode } };

/** Prunes the chat panel from a layout saved while the chat feature still
 *  existed: its state in the panels record, its id in every group's view list,
 *  and any group left without panels. Returns whether the node survives.
 *  Known limitation: chat inside floatingGroups is not pruned — the default
 *  layout never puts it there, and fromJSON tolerates the dangling reference. */
function pruneChat(node: GridNode): boolean {
  if (node.type === "leaf") {
    const state = node.data as GroupState | undefined;
    if (!state?.views) return true;
    state.views = state.views.filter((id) => id !== "chat");
    return state.views.length > 0;
  }
  if (Array.isArray(node.data)) {
    node.data = node.data.filter((child) => pruneChat(child as GridNode));
  }
  return true;
}

function sanitizeLayout(layout: StoredLayout): void {
  const panels = layout.panels;
  if (panels) {
    for (const [id, state] of Object.entries(panels)) {
      if (state?.component === "chat") delete panels[id];
    }
  }
  const root = layout.grid?.root;
  if (root) pruneChat(root);
}

export function loadLayout(): SerializedDockview | null {
  try {
    const raw = globalThis.localStorage?.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return null;
    const layout = JSON.parse(raw) as StoredLayout;
    sanitizeLayout(layout);
    return layout as unknown as SerializedDockview;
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

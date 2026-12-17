import type { DockviewApi, SerializedDockview } from "dockview-react";

/**
 * Per-browser dock layout. UI state only — never synced via Yjs.
 * v3: the tools strip is now a locked, headerless group; layouts stored under
 * the v2 key restore the old resizable, closable tools panel, so bumping the
 * key forces the corrected defaults.
 */
export const LAYOUT_STORAGE_KEY = "graffiti-dockview-layout-v3";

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

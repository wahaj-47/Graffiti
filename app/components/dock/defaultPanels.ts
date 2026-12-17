import type { AddPanelOptions, DockviewApi } from "dockview-react";

/**
 * Tools panel width in pixels. dockview clamps group panels to a 100px minimum
 * width unless overridden: the group reads its active panel's `minimumWidth`
 * (AddPanelOptions flattens `Partial<Constraints>` to top-level fields), so the
 * initial width and the minimum are both pinned here. 52px is the exact rendered
 * toolbar width: 36px shadcn Toggle buttons (`h-9 px-2 min-w-9`) + `m-1` (8px)
 * inside the `p-1` (8px) column wrapper.
 */
export const TOOLS_PANEL_WIDTH = 52;

/** Photoshop-style default arrangement: canvas fills the center, tools left, panels stacked right. */
export const DEFAULT_PANELS: AddPanelOptions[] = [
  { id: "canvas", component: "canvas", title: "Canvas" },
  {
    id: "tools",
    component: "tools",
    title: "Tools",
    position: { direction: "left" },
    initialWidth: TOOLS_PANEL_WIDTH,
    minimumWidth: TOOLS_PANEL_WIDTH,
    inactive: true,
  },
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

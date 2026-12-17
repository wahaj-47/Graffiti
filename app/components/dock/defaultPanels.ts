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
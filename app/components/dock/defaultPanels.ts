import type { AddGroupOptions, AddPanelOptions, DockviewApi } from "dockview-react";

/**
 * Tools panel width in pixels. dockview clamps group panels to a 100px minimum
 * width unless overridden: the group reads its active panel's `minimumWidth`
 * and `maximumWidth` — panel options are the only constraints that survive
 * layout serialization (group `constraints` are not) — so pinning both to 52px
 * makes the sash unmovable in either direction. 52px is the exact rendered
 * toolbar width: 36px shadcn Toggle buttons (`h-9 px-2 min-w-9`) + `m-1` (8px)
 * inside the `p-1` (8px) column wrapper.
 */
export const TOOLS_PANEL_WIDTH = 52;

/**
 * Id of the dockview group hosting the tools strip. Explicit so the panel
 * placement below can reference it, and serialized with the layout.
 */
export const TOOLS_GROUP_ID = "tools-group";

/**
 * One ordered layout mutation, applied as-is by {@link addDefaultPanels}.
 *
 * The tools strip is its own locked, headerless group rather than a plain
 * panel: `addPanel` cannot pass group options, and a group created via
 * `addGroup` with `hideHeader: true` renders no tab bar at all — so there is
 * no "Tools" label and no close button — while `locked: true` refuses every
 * user drop target on the strip. With the panel pinned at
 * `minimumWidth === maximumWidth` (see {@link TOOLS_PANEL_WIDTH}) the sash
 * cannot resize it either.
 */
export type DefaultLayoutStep =
  | { kind: "panel"; options: AddPanelOptions }
  | { kind: "group"; options: AddGroupOptions };

/** Photoshop-style default arrangement: canvas fills the center, tools left, panels stacked right. */
export const DEFAULT_LAYOUT: DefaultLayoutStep[] = [
  { kind: "panel", options: { id: "canvas", component: "canvas", title: "Canvas" } },
  {
    kind: "group",
    options: {
      id: TOOLS_GROUP_ID,
      direction: "left",
      hideHeader: true,
      locked: true,
      // Keep the canvas group active: an empty group would otherwise take over
      // as active, and every later direction-relative panel would split against
      // it instead of the canvas.
      skipSetActive: true,
    },
  },
  {
    kind: "panel",
    options: {
      id: "tools",
      component: "tools",
      position: { referenceGroup: TOOLS_GROUP_ID, direction: "within" },
      inactive: true,
      initialWidth: TOOLS_PANEL_WIDTH,
      minimumWidth: TOOLS_PANEL_WIDTH,
      maximumWidth: TOOLS_PANEL_WIDTH,
    },
  },
  {
    kind: "panel",
    options: {
      id: "properties",
      component: "properties",
      title: "Properties",
      position: { direction: "right" },
      initialWidth: 280,
      inactive: true,
    },
  },
  {
    kind: "panel",
    options: {
      id: "layers",
      component: "layers",
      title: "Layers",
      position: { referencePanel: "properties", direction: "below" },
      inactive: true,
    },
  },
  {
    kind: "panel",
    options: {
      id: "chat",
      component: "chat",
      title: "Chat",
      position: { referencePanel: "layers", direction: "below" },
      inactive: true,
    },
  },
];

export function addDefaultPanels(api: Pick<DockviewApi, "addPanel" | "addGroup">): void {
  for (const step of DEFAULT_LAYOUT) {
    if (step.kind === "group") api.addGroup(step.options);
    else api.addPanel(step.options);
  }
}
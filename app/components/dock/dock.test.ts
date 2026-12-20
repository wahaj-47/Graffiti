import { describe, expect, it, vi } from "vitest";
import type { AddGroupOptions, AddPanelOptions, DockviewApi, SerializedDockview } from "dockview-react";
import { DEFAULT_LAYOUT, TOOLS_GROUP_ID, TOOLS_PANEL_WIDTH, addDefaultPanels } from "./defaultPanels";
import { LAYOUT_STORAGE_KEY, loadLayout, saveLayout } from "./persistence";

function fakeApi() {
  const log: Array<{ kind: "panel" | "group"; id: string | undefined }> = [];
  const api = {
    addPanel: (options: AddPanelOptions) => {
      log.push({ kind: "panel", id: options.id });
    },
    addGroup: (options: AddGroupOptions) => {
      log.push({ kind: "group", id: options.id });
    },
    toJSON: () => ({ marker: "layout" }) as unknown as SerializedDockview,
  };
  return { api, log };
}

function panelOptions(id: string): AddPanelOptions | undefined {
  const step = DEFAULT_LAYOUT.find(
    (s): s is { kind: "panel"; options: AddPanelOptions } => s.kind === "panel" && s.options.id === id,
  );
  return step?.options;
}

function groupOptions(id: string): AddGroupOptions | undefined {
  const step = DEFAULT_LAYOUT.find(
    (s): s is { kind: "group"; options: AddGroupOptions } => s.kind === "group" && s.options.id === id,
  );
  return step?.options;
}

describe("addDefaultPanels", () => {
  it("applies the default layout in order: canvas, tools strip, right column", () => {
    const { api, log } = fakeApi();
    addDefaultPanels(api as unknown as Pick<DockviewApi, "addPanel" | "addGroup">);
    expect(log).toEqual([
      { kind: "panel", id: "canvas" },
      { kind: "group", id: TOOLS_GROUP_ID },
      { kind: "panel", id: "tools" },
      { kind: "panel", id: "properties" },
      { kind: "panel", id: "layers" },
    ]);
  });

  it("places tools left of the canvas and stacks the right column", () => {
    expect(panelOptions("canvas")?.position).toBeUndefined();
    expect(groupOptions(TOOLS_GROUP_ID)?.direction).toBe("left");
    expect(panelOptions("tools")?.position).toEqual({ referenceGroup: TOOLS_GROUP_ID, direction: "within" });
    expect(panelOptions("properties")?.position).toEqual({ direction: "right" });
    expect(panelOptions("layers")?.position).toEqual({ referencePanel: "properties", direction: "below" });
  });

  it("renders the tools strip headerless so it has no label and no close button", () => {
    const group = groupOptions(TOOLS_GROUP_ID);
    expect(group?.hideHeader).toBe(true);
    expect(group?.locked).toBe(true);
    // The tools panel must not land in the canvas group: its placement has to
    // name the headerless tools group explicitly.
    expect(panelOptions("tools")?.position).toBeDefined();
    // No title to leak into the group's accessible label if the header returns.
    expect(panelOptions("tools")?.title).toBeUndefined();
  });

  it("keeps the tools group active-independent of the tools panel", () => {
    // An empty group must not become the active group, or the direction-relative
    // panels after it would split against it instead of the canvas.
    expect(groupOptions(TOOLS_GROUP_ID)?.skipSetActive).toBe(true);
  });

  it("pins the tools panel at icon width with a matching minimum and maximum", () => {
    const tools = panelOptions("tools");
    expect(tools?.initialWidth).toBe(TOOLS_PANEL_WIDTH);
    expect(tools?.minimumWidth).toBe(TOOLS_PANEL_WIDTH);
    expect(tools?.maximumWidth).toBe(TOOLS_PANEL_WIDTH);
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

  it("drops a stale chat panel from a saved layout", () => {
    // Real dockview serialization shape (dockview-react 8.11.1): a grid tree of
    // group leaves whose `views` list panel ids, plus a flat `panels` record.
    const store = new Map<string, string>([
      [
        LAYOUT_STORAGE_KEY,
        JSON.stringify({
          grid: {
            root: {
              type: "branch",
              data: [
                { type: "leaf", data: { id: "g-canvas", views: ["canvas"] } },
                { type: "leaf", data: { id: "g-chat", views: ["chat"] } },
                { type: "leaf", data: { id: "g-right", views: ["properties", "layers", "chat"] } },
              ],
            },
          },
          panels: {
            canvas: { id: "canvas", component: "canvas" },
            properties: { id: "properties", component: "properties" },
            layers: { id: "layers", component: "layers" },
            chat: { id: "chat", component: "chat", title: "Chat" },
          },
        }),
      ],
    ]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: () => {} });
    const layout = loadLayout() as unknown as
      | {
          panels?: Record<string, { id?: string }>;
          grid?: { root?: { data?: Array<{ data?: { views?: string[] } }> } };
        }
      | null;
    expect(layout?.panels?.chat).toBeUndefined();
    expect(layout?.panels?.layers?.id).toBe("layers");
    const leaves = layout?.grid?.root?.data ?? [];
    expect(leaves).toHaveLength(2);
    expect(leaves.map((leaf) => leaf.data?.views)).toEqual([["canvas"], ["properties", "layers"]]);
    vi.unstubAllGlobals();
  });
});
import { describe, expect, it, vi } from "vitest";
import type { AddPanelOptions, DockviewApi, SerializedDockview } from "dockview-react";
import { DEFAULT_PANELS, TOOLS_PANEL_WIDTH, addDefaultPanels } from "./defaultPanels";
import { LAYOUT_STORAGE_KEY, loadLayout, saveLayout } from "./persistence";

function fakeApi() {
  const added: AddPanelOptions[] = [];
  const api = {
    addPanel: (options: AddPanelOptions) => {
      added.push(options);
    },
    toJSON: () => ({ marker: "layout" }) as unknown as SerializedDockview,
  };
  return { api, added };
}

describe("addDefaultPanels", () => {
  it("adds one panel per default definition, canvas first", () => {
    const { api, added } = fakeApi();
    addDefaultPanels(api as unknown as Pick<DockviewApi, "addPanel">);
    expect(added.map((p) => p.id)).toEqual(["canvas", "tools", "properties", "layers", "chat"]);
  });

  it("places tools left of the canvas and stacks the right column", () => {
    expect(DEFAULT_PANELS[0].position).toBeUndefined();
    expect(DEFAULT_PANELS[1].position).toEqual({ direction: "left" });
    expect(DEFAULT_PANELS[2].position).toEqual({ direction: "right" });
    expect(DEFAULT_PANELS[3].position).toEqual({ referencePanel: "properties", direction: "below" });
    expect(DEFAULT_PANELS[4].position).toEqual({ referencePanel: "layers", direction: "below" });
  });

  it("keeps the tools panel at icon width with a matching minimum", () => {
    const tools = DEFAULT_PANELS.find((p) => p.id === "tools");
    expect(tools?.initialWidth).toBe(TOOLS_PANEL_WIDTH);
    expect(tools?.minimumWidth).toBe(TOOLS_PANEL_WIDTH);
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

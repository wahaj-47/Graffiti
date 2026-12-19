import type { FederatedPointerEvent } from "pixi.js";
import { Doc } from "yjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Tool } from "./Tool";
import { RotateTool } from "./RotateTool";
import type { ToolRunContext, ViewHooks } from "~/types";

function makeCtx(view?: ViewHooks): ToolRunContext {
  return {
    getLayerId: () => "base",
    nextOrder: () => 0,
    sampleColor: () => null,
    setColor: () => {},
    view,
  };
}

function ev(x: number, y: number) {
  return { global: { x, y }, target: {}, getLocalPosition: () => ({ x, y }) } as unknown as FederatedPointerEvent;
}

describe("RotateTool", () => {
  let setRotation: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    RotateTool.dragged = false;
    Tool.isPointerDown = false;
    Tool.isPointerOver = false;
    setRotation = vi.fn();
  });

  function setup(view: ViewHooks = { getRotation: () => 0, setRotation, getCenter: () => ({ x: 0, y: 0 }) }) {
    const doc = new Doc();
    const tool = new RotateTool(doc, {}, makeCtx(view));
    return { doc, tool };
  }

  it("dragging from angle 0 to π/2 rotates by π/2 and flags dragged", () => {
    const { tool } = setup();
    tool.onPointerDown(ev(10, 0)); // angle 0 relative to center
    tool.onPointerMove(ev(0, 10)); // angle π/2
    expect(setRotation).toHaveBeenCalledWith(Math.PI / 2);
    expect(RotateTool.dragged).toBe(true);
  });

  it("rotates cumulatively from the start angle, not incrementally", () => {
    const { tool } = setup();
    tool.onPointerDown(ev(10, 0)); // start angle 0
    tool.onPointerMove(ev(0, 10)); // angle π/2 → delta π/2
    tool.onPointerMove(ev(-10, 0)); // angle π → delta π (not π/2 again)
    expect(setRotation.mock.calls).toEqual([[Math.PI / 2], [Math.PI]]);
  });

  it("does not flag dragged below the 0.05 rad threshold", () => {
    const { tool } = setup();
    tool.onPointerDown(ev(10, 0));
    tool.onPointerMove(ev(10 * Math.cos(0.03), 10 * Math.sin(0.03))); // 0.03 rad < 0.05
    expect(RotateTool.dragged).toBe(false);
  });

  it("ignores moves when the pointer is not down", () => {
    const { tool } = setup();
    tool.onPointerMove(ev(0, 10)); // no pointer down
    expect(setRotation).not.toHaveBeenCalled();
  });

  it("does not throw when the context has no view hooks", () => {
    const doc = new Doc();
    const tool = new RotateTool(doc, {}, makeCtx()); // no `view` key
    expect(() => {
      tool.onPointerDown(ev(10, 0));
      tool.onPointerMove(ev(0, 10));
      tool.onPointerUp(ev(0, 10));
    }).not.toThrow();
    expect(setRotation).not.toHaveBeenCalled();
  });
});

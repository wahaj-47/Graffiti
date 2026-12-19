import type { FederatedPointerEvent } from "pixi.js";
import { Doc } from "yjs";
import { describe, expect, it, vi } from "vitest";
import { Tool } from "./Tool";
import { StrokeTool, type StrokeToolConfig } from "./StrokeTool";
import { ensureSchema, strokeKey, type StrokeRecord } from "../schema";
import type { ToolRunContext } from "~/types";

class TestBrush extends StrokeTool<StrokeToolConfig> {
  id = "test-brush";
}

const ctx: ToolRunContext = {
  getLayerId: () => "base",
  nextOrder: () => 0,
  sampleColor: () => null,
  setColor: () => {},
};

function ev(x: number, y: number, pressure = 0.5, pointerType?: string) {
  return {
    global: { x, y },
    target: {},
    pressure,
    pointerType,
    shiftKey: false,
    getLocalPosition: () => ({ x, y }),
  } as unknown as FederatedPointerEvent;
}

function setup(smoothing: number) {
  const doc = new Doc();
  ensureSchema(doc);
  const tool = new TestBrush(doc, { radius: 4, opacity: 1, smoothing }, ctx);
  return { doc, tool };
}

function firstRecord(doc: Doc): StrokeRecord {
  return Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
}

function geom(doc: Doc, id: string) {
  return doc.getArray(strokeKey(id)).toArray();
}

describe("StrokeTool stroke lifecycle", () => {
  it("registers an uncommitted stroke on pointer down and commits on release", () => {
    const { doc, tool } = setup(0.5);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));

    const strokes = doc.getMap<StrokeRecord>("strokes");
    expect(strokes.size).toBe(1);
    const rec = firstRecord(doc);
    expect(rec.done).toBe(false);
    expect(rec.layerId).toBe("base");
    expect(rec.order).toBe(0);

    tool.onPointerMove(ev(10, 0));
    tool.onPointerUp(ev(10, 0));

    expect(strokes.get(rec.id)!.done).toBe(true);
    expect(geom(doc, rec.id)).toEqual([
      { a: "p", x: 0, y: 0, p: 1 },
      { a: "p", x: 5, y: 0, p: 1 }, // last + (1 - smoothing) * dx
    ]);
  });

  it("no smoothing at smoothing = 0 passes raw points", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));
    tool.onPointerMove(ev(10, 0));
    tool.onPointerUp(ev(10, 0)); // moves are buffered; release flushes them
    expect(geom(doc, firstRecord(doc).id)[1]).toEqual({ a: "p", x: 10, y: 0, p: 1 });
  });

  it("buffers moves and pushes them on the throttle timer", () => {
    vi.useFakeTimers();
    try {
      const { doc, tool } = setup(0);
      tool.onPointerOver(ev(0, 0));
      tool.onPointerDown(ev(0, 0));
      tool.onPointerMove(ev(5, 0));
      tool.onPointerMove(ev(10, 0));
      expect(geom(doc, firstRecord(doc).id)).toHaveLength(1); // first point only
      vi.advanceTimersByTime(50);
      expect(geom(doc, firstRecord(doc).id)).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("skips moves whose smoothed step is below the distance threshold", () => {
    const { doc, tool } = setup(0.5);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));
    tool.onPointerMove(ev(0.5, 0)); // dx² = 0.25 < 1 → skipped
    tool.onPointerUp(ev(0.5, 0));
    expect(geom(doc, firstRecord(doc).id)).toHaveLength(1);
  });

  it("ignores moves when the pointer is not down", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerMove(ev(10, 0)); // no stroke in progress
    expect(doc.getMap("strokes").size).toBe(0);
  });

  it("commits the stroke on pointer cancel", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));
    tool.onPointerCancel(ev(5, 5));
    expect(firstRecord(doc).done).toBe(true);
  });

  it("records pen pressure verbatim, including on moves", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0, 0.2, "pen"));
    tool.onPointerDown(ev(0, 0, 0.2, "pen"));
    expect(geom(doc, firstRecord(doc).id)[0]).toEqual({ a: "p", x: 0, y: 0, p: 0.2 });

    tool.onPointerMove(ev(10, 0, 0.8, "pen"));
    tool.onPointerUp(ev(10, 0, 0.8, "pen")); // release flushes buffered moves
    expect(geom(doc, firstRecord(doc).id)[1]).toEqual({ a: "p", x: 10, y: 0, p: 0.8 });
  });

  it("records full pressure for mouse input regardless of reported pressure", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0, 0, "mouse"));
    tool.onPointerDown(ev(0, 0, 0, "mouse"));
    expect(geom(doc, firstRecord(doc).id)[0]).toEqual({ a: "p", x: 0, y: 0, p: 1 });
  });

  it("stores a config snapshot so later slider edits can't rewrite past strokes", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));
    const rec = firstRecord(doc);
    tool.setConfig({ ...tool.getConfig(), radius: 99 });
    expect(rec.config.radius).toBe(4);
    expect(rec.config).not.toBe(tool.getConfig());
  });

  it("endTransaction on a completed stroke does not re-commit", () => {
    const { doc, tool } = setup(0);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));
    tool.onPointerUp(ev(0, 0));
    tool.onPointerUp(ev(0, 0)); // second up: no new record, no crash
    expect(doc.getMap("strokes").size).toBe(1);
    expect(firstRecord(doc).done).toBe(true);
  });
});

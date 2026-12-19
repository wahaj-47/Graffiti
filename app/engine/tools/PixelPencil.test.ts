import type { FederatedPointerEvent } from "pixi.js";
import { Doc } from "yjs";
import { describe, expect, it } from "vitest";
import { PixelPencil, type PixelPencilConfig } from "./PixelPencil";
import { ensureSchema, strokeKey, type StrokeRecord } from "../schema";
import type { ToolRunContext } from "~/types";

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

function firstRecord(doc: Doc): StrokeRecord {
  return Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
}

function geom(doc: Doc, id: string) {
  return doc.getArray(strokeKey(id)).toArray();
}

function setup(overrides: Partial<PixelPencilConfig> = {}) {
  const doc = new Doc();
  ensureSchema(doc);
  const tool = new PixelPencil(
    doc,
    { color: "#ff0000", radius: 4, opacity: 1, smoothing: 0, pixel: true, ...overrides },
    ctx,
  );
  return { doc, tool };
}

describe("PixelPencil", () => {
  it("flows config into the stroke record, carrying the pixel flag", () => {
    const { doc, tool } = setup();
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));

    const rec = firstRecord(doc);
    expect(rec.config.id).toBe("pixel-pencil");
    expect(rec.config.pixel).toBe(true);
    expect(rec.config.color).toBe("#ff0000");
  });

  it("radius setter rounds to integers (engine-side enforcement)", () => {
    const { tool } = setup();
    tool.radius = 4.7;
    expect(tool.getConfig().radius).toBe(5);
    tool.radius = 2.2;
    expect(tool.getConfig().radius).toBe(2);
  });

  it("commits on move + release, like every StrokeTool", () => {
    const { doc, tool } = setup();
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));

    tool.onPointerMove(ev(10, 0));
    tool.onPointerUp(ev(10, 0));

    expect(firstRecord(doc).done).toBe(true);
    expect(geom(doc, firstRecord(doc).id)).toEqual([
      { a: "p", x: 0, y: 0, p: 1 },
      { a: "p", x: 10, y: 0, p: 1 },
    ]);
  });
});

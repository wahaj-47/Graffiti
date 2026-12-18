import type { FederatedPointerEvent, Graphics } from "pixi.js";
import { Doc } from "yjs";
import { describe, expect, it } from "vitest";
import { Fill, paintFill } from "./Fill";
import { Tool } from "./Tool";
import { ensureSchema, strokeKey, type Instruction, type StrokeRecord } from "../schema";
import { getGProps } from "../decorators/GProperty";
import { computeFillSpans, type RasterStroke } from "../brush/floodfill";
import type { ToolRunContext } from "~/types";

const ctx: ToolRunContext = {
  getLayerId: () => "base",
  nextOrder: () => 0,
  sampleColor: () => null,
  setColor: () => {},
};

/** A ctx whose active-layer pixels are entirely clear (no ink anywhere). */
function clearPixelCtx(width: number, height: number): ToolRunContext {
  const mask = new Uint8Array(width * height);
  return { ...ctx, readInkMask: () => mask };
}

/** A ctx with no renderer available, i.e. readInkMask reports "no pixels". */
function noPixelCtx(): ToolRunContext {
  return { ...ctx, readInkMask: () => null };
}

function ev(x: number, y: number) {
  return { target: {}, getLocalPosition: () => ({ x, y }) } as unknown as FederatedPointerEvent;
}

/** A closed 80x80 rectangle border built from four line strokes, as committed records. */
function closedRegion(): { records: StrokeRecord[]; geoms: Record<string, Instruction[]> } {
  const config = { id: "line-tool", radius: 4, color: "#000000", opacity: 1 };
  const records: StrokeRecord[] = [];
  const geoms: Record<string, Instruction[]> = {};
  const segments: [number, number, number, number][] = [
    [10, 10, 90, 10],
    [90, 10, 90, 90],
    [90, 90, 10, 90],
    [10, 90, 10, 10],
  ];
  segments.forEach(([x1, y1, x2, y2], i) => {
    const id = `region-${i}`;
    records.push({ id, layerId: "base", order: i, done: true, config });
    geoms[id] = [{ a: "line", x1, y1, x2, y2 }];
  });
  return { records, geoms };
}

function setup() {
  const doc = new Doc();
  ensureSchema(doc);
  const { records, geoms } = closedRegion();
  const strokes = doc.getMap<StrokeRecord>("strokes");
  for (const record of records) {
    strokes.set(record.id, record);
    doc.getArray<Instruction>(strokeKey(record.id)).push(geoms[record.id]);
  }
  const rasterStrokes: RasterStroke[] = records.map((record) => ({
    config: record.config as { id?: string; radius?: number; erase?: boolean },
    instructions: geoms[record.id],
  }));
  return { doc, rasterStrokes };
}

function fillRecords(doc: Doc): StrokeRecord[] {
  return Array.from(doc.getMap<StrokeRecord>("strokes").values()).filter(
    (record) => record && (record.config as { id?: string }).id === "fill-tool",
  );
}

/** True when (x, y) falls inside one of the [y, xStart, xLength] spans. */
function spanCovers(spans: number[][], x: number, y: number): boolean {
  return spans.some(([sy, x0, len]) => sy === y && x >= x0 && x < x0 + len);
}

/** Seeds a single closed-rect stroke record and returns the doc. */
function setupSingleStroke(record: StrokeRecord): Doc {
  const doc = new Doc();
  ensureSchema(doc);
  doc.getMap<StrokeRecord>("strokes").set(record.id, record);
  doc.getArray<Instruction>(strokeKey(record.id)).push([{ a: "rect", x: 10, y: 10, w: 80, h: 80 }]);
  return doc;
}

const rectConfig = { id: "rect-tool", radius: 4, color: "#000000", opacity: 1 };

/** Graphics stub recording the calls paintFill makes (rect + fill only). */
function stubGraphics() {
  const rects: number[][] = [];
  const fills: unknown[][] = [];
  const g = {
    rect: (x: number, y: number, w: number, h: number) => rects.push([x, y, w, h]),
    fill: (...args: unknown[]) => fills.push(args),
  } as unknown as Graphics;
  return { g, rects, fills };
}

describe("Fill tool", () => {
  it("tapping inside a closed region commits one fill stroke whose spans survive Yjs read-back", () => {
    const { doc, rasterStrokes } = setup();
    const tool = new Fill(doc, { color: "#ff0000" }, ctx);

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 50));

    const fills = fillRecords(doc);
    expect(fills).toHaveLength(1);
    const record = fills[0];
    expect(record.layerId).toBe("base");
    expect(record.done).toBe(true);

    // Read the geometry back out of the YArray and compare against a fresh computation.
    // Yjs stores the geometry flat: one item per instruction, so the array holds the
    // single fill instruction whose nested `spans` plain arrays must survive the round-trip.
    const geom = doc.getArray<Instruction>(strokeKey(record.id)).toArray();
    expect(geom).toHaveLength(1);
    const [inst] = geom;
    expect(inst.a).toBe("fill");
    if (inst.a !== "fill") throw new Error("expected a fill instruction");
    const expected = computeFillSpans(rasterStrokes, 1920, 1080, 50, 50);
    expect(expected.length).toBeGreaterThan(0);
    expect(inst.spans).toEqual(expected);
  });

  it("tapping on ink creates no record", () => {
    const { doc } = setup();
    const before = doc.getMap("strokes").size;
    const tool = new Fill(doc, { color: "#ff0000" }, ctx);

    tool.onPointerDown(ev(10, 10)); // on the border line
    tool.onPointerUp(ev(10, 10));

    expect(doc.getMap("strokes").size).toBe(before);
    expect(fillRecords(doc)).toHaveLength(0);
  });

  it("pointerup without a prior pointerdown on the artboard commits no fill", () => {
    // pixi delivers pointerup to the artboard's hitArea regardless of where mousedown
    // started (e.g. dragging out of the DetailsPanel), so the tool must not fill.
    Tool.isPointerDown = false;
    const { doc } = setup();
    const before = doc.getMap("strokes").size;
    const tool = new Fill(doc, { color: "#ff0000" }, ctx);

    tool.onPointerUp(ev(50, 50));

    expect(doc.getMap("strokes").size).toBe(before);
    expect(fillRecords(doc)).toHaveLength(0);
  });

  it("releasing far from the pointerdown position (drag-to-pan) commits no fill", () => {
    // pixi-viewport drag always ends with pointerup over the artboard; Fill is click-only.
    const { doc } = setup();
    const before = doc.getMap("strokes").size;
    const tool = new Fill(doc, { color: "#ff0000" }, ctx);

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 200)); // travel 150px > 4px threshold

    expect(doc.getMap("strokes").size).toBe(before);
    expect(fillRecords(doc)).toHaveLength(0);
  });

  it("does not treat a foreign-layer stroke as a barrier", () => {
    // The only stroke sits on another layer; tapping inside it on the active layer
    // must still fill (spans include the rect interior). A layerId-filter regression
    // would exclude the interior and fail this.
    const record: StrokeRecord = { id: "foreign-rect", layerId: "other", order: 0, done: true, config: rectConfig };
    const doc = setupSingleStroke(record);
    const tool = new Fill(doc, { color: "#ff0000" }, ctx);

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 50));

    const fills = fillRecords(doc);
    expect(fills).toHaveLength(1);
    const [inst] = doc.getArray<Instruction>(strokeKey(fills[0].id)).toArray();
    if (inst.a !== "fill") throw new Error("expected a fill instruction");
    expect(spanCovers(inst.spans, 50, 50)).toBe(true);
  });

  it("does not treat an in-progress (done: false) stroke as a barrier", () => {
    const record: StrokeRecord = { id: "wip-rect", layerId: "base", order: 0, done: false, config: rectConfig };
    const doc = setupSingleStroke(record);
    const tool = new Fill(doc, { color: "#ff0000" }, ctx);

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 50));

    const fills = fillRecords(doc);
    expect(fills).toHaveLength(1);
    const [inst] = doc.getArray<Instruction>(strokeKey(fills[0].id)).toArray();
    if (inst.a !== "fill") throw new Error("expected a fill instruction");
    expect(spanCovers(inst.spans, 50, 50)).toBe(true);
  });

  it("prefers the pixel-readback barrier over stroke geometry when a renderer is present", () => {
    // Geometry says a closed rect walls off the interior; the pixels say the layer is
    // completely clear. Fill must follow the pixels and flood the whole canvas.
    const { doc } = setup();
    const tool = new Fill(doc, { color: "#ff0000" }, clearPixelCtx(1920, 1080));

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 50));

    const fills = fillRecords(doc);
    expect(fills).toHaveLength(1);
    const [inst] = doc.getArray<Instruction>(strokeKey(fills[0].id)).toArray();
    if (inst.a !== "fill") throw new Error("expected a fill instruction");
    // One span per row, each covering the full artboard width.
    expect(inst.spans).toHaveLength(1080);
    expect(inst.spans[0]).toEqual([0, 0, 1920]);
    expect(inst.spans[1079]).toEqual([1079, 0, 1920]);
  });

  it("respects an ink barrier that exists only in the pixels", () => {
    // No strokes at all, but the readback mask walls off x >= 100. Fill must stop there.
    const { doc } = setup();
    const mask = new Uint8Array(1920 * 1080);
    for (let y = 0; y < 1080; y++) for (let x = 100; x < 1920; x++) mask[y * 1920 + x] = 1;
    const tool = new Fill(doc, { color: "#ff0000" }, { ...ctx, readInkMask: () => mask });

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 50));

    const fills = fillRecords(doc);
    expect(fills).toHaveLength(1);
    const [inst] = doc.getArray<Instruction>(strokeKey(fills[0].id)).toArray();
    if (inst.a !== "fill") throw new Error("expected a fill instruction");
    expect(spanCovers(inst.spans, 0, 500)).toBe(true);
    expect(spanCovers(inst.spans, 99, 500)).toBe(true);
    expect(spanCovers(inst.spans, 100, 500)).toBe(false);
  });

  it("falls back to stroke geometry when no renderer is available", () => {
    // Headless/test environments have no WebGL; the geometry path must still work.
    const { doc, rasterStrokes } = setup();
    const tool = new Fill(doc, { color: "#ff0000" }, noPixelCtx());

    tool.onPointerDown(ev(50, 50));
    tool.onPointerUp(ev(50, 50));

    const fills = fillRecords(doc);
    expect(fills).toHaveLength(1);
    const [inst] = doc.getArray<Instruction>(strokeKey(fills[0].id)).toArray();
    if (inst.a !== "fill") throw new Error("expected a fill instruction");
    expect(inst.spans).toEqual(computeFillSpans(rasterStrokes, 1920, 1080, 50, 50));
  });

  it("exposes a single Color property", () => {
    const doc = new Doc();
    ensureSchema(doc);
    const tool = new Fill(doc, { color: "#000000" }, ctx);
    expect(getGProps(tool).map((p) => p.label)).toEqual(["Color"]);
  });
});

describe("paintFill", () => {
  const fill = (spans: number[][]): Instruction => ({ a: "fill", spans });

  it("merges vertically adjacent spans sharing an x-range into one rect", () => {
    const { g, rects, fills } = stubGraphics();
    paintFill(g, [fill([[10, 5, 20], [11, 5, 20]])], { id: "fill-tool", color: "#ff0000" });
    expect(rects).toEqual([[5, 10, 20, 2]]); // x, y, w, h
    expect(fills).toHaveLength(1);
  });

  it("does not merge spans with different x-ranges", () => {
    const { g, rects } = stubGraphics();
    paintFill(g, [fill([[10, 5, 20], [11, 6, 20]])], { id: "fill-tool", color: "#ff0000" });
    expect(rects).toEqual([
      [5, 10, 20, 1],
      [6, 11, 20, 1],
    ]);
  });

  it("ignores non-fill instructions", () => {
    const { g, rects, fills } = stubGraphics();
    paintFill(g, [{ a: "line", x1: 0, y1: 0, x2: 10, y2: 10 }], { id: "fill-tool", color: "#ff0000" });
    expect(rects).toEqual([]);
    expect(fills).toEqual([]);
  });

  it("draws every fill instruction in one composited path", () => {
    const { g, rects, fills } = stubGraphics();
    paintFill(g, [fill([[0, 0, 5]]), fill([[10, 10, 5]])], { id: "fill-tool", color: "#ff0000" });
    expect(rects).toEqual([
      [0, 0, 5, 1],
      [10, 10, 5, 1],
    ]);
    // A single fill() composites all added paths at once (matches paintPoints).
    expect(fills).toHaveLength(1);
    expect(fills[0][0]).toEqual({ color: "#ff0000", alpha: 1 });
  });
});
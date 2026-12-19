import type { FederatedPointerEvent, Graphics, Point } from "pixi.js";
import { Doc } from "yjs";
import { describe, expect, it, vi, afterEach } from "vitest";
import { Line, paint } from "./Line";
import type { Instruction, StrokeRecord } from "~/engine/schema";
import type { ToolRunContext } from "~/types";

const pt = (x: number, y: number) => ({ x, y }) as Point;
type LineInstr = Extract<Instruction, { a: "line" }>;

const ctx: ToolRunContext = {
  getLayerId: () => "base",
  nextOrder: () => 0,
  sampleColor: () => null,
  setColor: () => {},
};

function makeLine() {
  return new Line(new Doc(), { radius: 2, opacity: 1, color: "#fff" }, ctx);
}

describe("Line.shape", () => {
  const line = makeLine();

  it("passes through endpoints without shift", () => {
    expect(line.shape(pt(0, 0), pt(50, 30), false)).toEqual({
      a: "line",
      x1: 0,
      y1: 0,
      x2: 50,
      y2: 30,
    });
  });

  it("snaps to 45° with shift, preserving length", () => {
    const s = line.shape(pt(0, 0), pt(50, 30), true) as LineInstr;
    const len = Math.hypot(50, 30);
    expect(s.x2).toBeCloseTo(len * Math.SQRT1_2);
    expect(s.y2).toBeCloseTo(len * Math.SQRT1_2);
    expect(Math.hypot(s.x2 - s.y2)).toBeCloseTo(0); // x2 == y2 for 45°
  });

  it("snaps down-right into the fourth quadrant", () => {
    const s = line.shape(pt(0, 0), pt(50, -30), true) as LineInstr;
    expect(s.x2).toBeCloseTo(Math.hypot(50, -30) * Math.SQRT1_2);
    expect(s.y2).toBeCloseTo(-Math.hypot(50, -30) * Math.SQRT1_2);
  });

  it("snaps steep drags to vertical", () => {
    const s = line.shape(pt(0, 0), pt(20, 60), true) as LineInstr;
    expect(s.x2).toBeCloseTo(0);
    expect(s.y2).toBeCloseTo(Math.hypot(20, 60));
  });
});

describe("Line.paint", () => {
  it("strokes one line per instruction", () => {
    const calls: string[] = [];
    const g = {
      moveTo: (x: number, y: number) => calls.push(`moveTo:${x},${y}`),
      lineTo: (x: number, y: number) => calls.push(`lineTo:${x},${y}`),
      stroke: () => calls.push("stroke"),
    } as unknown as Graphics;

    paint(g, [{ a: "line", x1: 0, y1: 0, x2: 10, y2: 10 }], {
      id: "line-tool",
      radius: 2,
      opacity: 1,
      color: "#fff",
    });

    expect(calls).toEqual(["moveTo:0,0", "lineTo:10,10", "stroke"]);
  });
});

describe("Line pointer lifecycle", () => {
  afterEach(() => vi.useRealTimers());

  const ev = (x: number, y: number, shift = false) =>
    ({
      global: { x, y },
      target: {},
      shiftKey: shift,
      pressure: 0.5,
      getLocalPosition: () => ({ x, y }),
    }) as unknown as FederatedPointerEvent;

  it("begins with a zero-length shape and commits one instruction on release", () => {
    vi.useFakeTimers();
    const doc = new Doc();
    const tool = new Line(doc, { radius: 2, opacity: 1, color: "#fff" }, ctx);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));

    const rec = Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
    const geom = doc.getArray(`stroke:${rec.id}`);
    expect(geom.toArray()).toEqual([{ a: "line", x1: 0, y1: 0, x2: 0, y2: 0 }]);

    tool.onPointerMove(ev(10, 5));
    vi.advanceTimersByTime(50); // throttle flush
    expect(geom.toArray()).toHaveLength(1); // replaced in place, not appended
    expect(geom.toArray()[0]).toMatchObject({ x2: 10, y2: 5 });

    tool.onPointerUp(ev(10, 5));
    expect(doc.getMap<StrokeRecord>("strokes").get(rec.id)!.done).toBe(true);
  });

  it("tap creates a committed zero-length stroke", () => {
    const doc = new Doc();
    const tool = new Line(doc, { radius: 2, opacity: 1, color: "#fff" }, ctx);
    tool.onPointerTap(ev(7, 9));
    const rec = Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
    expect(rec.done).toBe(true);
    expect(doc.getArray(`stroke:${rec.id}`).toArray()).toEqual([{ a: "line", x1: 7, y1: 9, x2: 7, y2: 9 }]);
  });

  it("buffers move updates and flushes the latest shape on the throttle timer", () => {
    vi.useFakeTimers();
    const doc = new Doc();
    const tool = new Line(doc, { radius: 2, opacity: 1, color: "#fff" }, ctx);
    tool.onPointerOver(ev(0, 0));
    tool.onPointerDown(ev(0, 0));

    const rec = Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
    const geom = doc.getArray(`stroke:${rec.id}`);

    tool.onPointerMove(ev(10, 5));
    tool.onPointerMove(ev(20, 10)); // buffered: no transaction yet
    expect(geom.toArray()).toHaveLength(1);
    expect(geom.toArray()[0]).toMatchObject({ x2: 0, y2: 0 });

    vi.advanceTimersByTime(50);
    expect(geom.toArray()).toHaveLength(1); // replaced in place, latest wins
    expect(geom.toArray()[0]).toMatchObject({ x2: 20, y2: 10 });

    tool.onPointerUp(ev(20, 10));
    expect(doc.getMap<StrokeRecord>("strokes").get(rec.id)!.done).toBe(true);
  });

  it("keeps the drag start when pixi reuses the event's global point", () => {
    vi.useFakeTimers();
    // Pixi reuses one FederatedPointerEvent across dispatches and overwrites
    // `event.global` each time (EventSystem: event.global.copyFrom(event.screen)).
    // A saved reference to that point would drift, collapsing shapes to a
    // zero-length line at the current position.
    const doc = new Doc();
    const tool = new Line(doc, { radius: 2, opacity: 1, color: "#fff" }, ctx);
    const event = {
      global: { x: 0, y: 0 },
      target: {},
      shiftKey: false,
      pressure: 0.5,
      // pixi semantics: getLocalPosition(container, point?, globalPos?) writes the
      // result into `point` when provided and returns that same object.
      getLocalPosition: (_container: unknown, point?: { x: number; y: number }) => {
        const out = point ?? { x: 0, y: 0 };
        out.x = event.global.x;
        out.y = event.global.y;
        return out;
      },
    } as unknown as FederatedPointerEvent;

    tool.onPointerOver(event);
    tool.onPointerDown(event);

    event.global.x = 10; // simulate pixi overwriting global on the next dispatch
    event.global.y = 5;
    tool.onPointerMove(event);
    vi.advanceTimersByTime(50); // throttle flush

    const rec = Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
    const geom = doc.getArray(`stroke:${rec.id}`).toArray()[0] as LineInstr;
    expect(geom).toMatchObject({ a: "line", x1: 0, y1: 0, x2: 10, y2: 5 });
  });
});

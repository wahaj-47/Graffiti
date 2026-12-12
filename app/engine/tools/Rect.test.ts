import type { Graphics, Point } from "pixi.js";
import { Doc } from "yjs";
import { describe, expect, it } from "vitest";
import { Rect, paint } from "./Rect";

const pt = (x: number, y: number) => ({ x, y }) as Point;
import type { ToolRunContext } from "~/types";

const ctx: ToolRunContext = {
  getLayerId: () => "base",
  nextOrder: () => 0,
  sampleColor: () => null,
  setColor: () => {},
};

function makeRect() {
  return new Rect(new Doc(), { radius: 2, opacity: 1, color: "#fff" }, ctx);
}

describe("Rect.shape", () => {
  const rect = makeRect();

  it("normalizes negative drags to a positive rect", () => {
    expect(rect.shape(pt(50, 30), pt(0, 0), false)).toEqual({ a: "rect", x: 0, y: 0, w: 50, h: 30 });
  });

  it("shift constrains to a square", () => {
    expect(rect.shape(pt(0, 0), pt(50, 30), true)).toEqual({ a: "rect", x: 0, y: 0, w: 50, h: 50 });
    expect(rect.shape(pt(0, 0), pt(30, 50), true)).toEqual({ a: "rect", x: 0, y: 0, w: 50, h: 50 });
  });

  it("zero-length drag on tap yields a point-sized rect", () => {
    expect(rect.shape(pt(7, 9), pt(7, 9), false)).toEqual({ a: "rect", x: 7, y: 9, w: 0, h: 0 });
  });
});

describe("Rect.paint", () => {
  it("rects and strokes one per instruction", () => {
    const calls: string[] = [];
    const g = {
      rect: (x: number, y: number, w: number, h: number) => calls.push(`rect:${x},${y},${w},${h}`),
      stroke: () => calls.push("stroke"),
    } as unknown as Graphics;

    paint(g, [{ a: "rect", x: 1, y: 2, w: 3, h: 4 }], { id: "rect-tool", radius: 2, opacity: 1, color: "#fff" });
    expect(calls).toEqual(["rect:1,2,3,4", "stroke"]);
  });
});

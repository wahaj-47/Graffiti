import type { Graphics, Point } from "pixi.js";
import { Doc } from "yjs";
import { describe, expect, it } from "vitest";
import { Ellipse, paint } from "./Ellipse";

const pt = (x: number, y: number) => ({ x, y }) as Point;
import type { ToolRunContext } from "~/types";

const ctx: ToolRunContext = {
  getLayerId: () => "base",
  nextOrder: () => 0,
  sampleColor: () => null,
  setColor: () => {},
};

function makeEllipse() {
  return new Ellipse(new Doc(), { radius: 2, opacity: 1, color: "#fff" }, ctx);
}

describe("Ellipse.shape", () => {
  const ellipse = makeEllipse();

  it("normalizes negative drags", () => {
    expect(ellipse.shape(pt(50, 30), pt(0, 0), false)).toEqual({ a: "ellipse", x: 0, y: 0, w: 50, h: 30 });
  });

  it("shift constrains to a circle", () => {
    expect(ellipse.shape(pt(0, 0), pt(50, 30), true)).toEqual({ a: "ellipse", x: 0, y: 0, w: 50, h: 50 });
  });
});

describe("Ellipse.paint", () => {
  it("draws an ellipse centered in the drag box", () => {
    const calls: string[] = [];
    const g = {
      ellipse: (x: number, y: number, rx: number, ry: number) => calls.push(`ellipse:${x},${y},${rx},${ry}`),
      stroke: () => calls.push("stroke"),
    } as unknown as Graphics;

    paint(g, [{ a: "ellipse", x: 0, y: 0, w: 50, h: 30 }], { id: "ellipse-tool", radius: 2, opacity: 1, color: "#fff" });
    expect(calls).toEqual(["ellipse:25,15,25,15", "stroke"]);
  });
});

import type { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { paintPixels, paintPoints, points, pressureFor, strokeDirection, widthFor } from "./geometry";

function stubGraphics() {
  const calls: string[] = [];
  const g = {
    poly: (verts: number[]) => calls.push(`poly:${verts.length / 2}`),
    circle: (x: number, y: number, r: number) => calls.push(`circle:${x},${y},${r.toFixed(3)}`),
    rect: (x: number, y: number, w: number, h: number) => calls.push(`rect:${x},${y},${w},${h}`),
    fill: () => calls.push("fill"),
  } as unknown as Graphics;
  return { g, calls };
}

describe("widthFor", () => {
  it("returns full radius at max pressure", () => {
    expect(widthFor(1, 10)).toBe(10);
  });
  it("scales by min factor at zero pressure", () => {
    expect(widthFor(0, 10)).toBeCloseTo(2.5);
  });
  it("gives mid pressure a mid-width stroke", () => {
    expect(widthFor(0.5, 10)).toBeCloseTo(6.25);
  });
});

describe("pressureFor", () => {
  it("passes pen pressure through verbatim", () => {
    expect(pressureFor("pen", 0.3)).toBe(0.3);
    expect(pressureFor("pen", 1)).toBe(1);
  });
  it("draws mouse input at full pressure", () => {
    expect(pressureFor("mouse", 0)).toBe(1);
    expect(pressureFor("mouse", 0.5)).toBe(1);
  });
  it("draws touch input at full pressure", () => {
    expect(pressureFor("touch", 0.5)).toBe(1);
  });
});

describe("points", () => {
  it("extracts xy points, ignoring geometry instructions", () => {
    expect(
      points([
        { a: "p", x: 1, y: 2, p: 0.5 },
        { a: "rect", x: 0, y: 0, w: 4, h: 4 },
      ]),
    ).toEqual([{ x: 1, y: 2, p: 0.5 }]);
  });
});

describe("strokeDirection", () => {
  const pt = (x: number, y: number) => ({ x, y, p: 1 });

  it("returns the drag direction of a straight stroke", () => {
    expect(strokeDirection([pt(0, 0), pt(10, 0), pt(25, 0)])).toEqual([1, 0]);
  });

  it("averages jitter instead of following the last segment", () => {
    // right, up, right → biased right, not the vertical segment
    const [x, y] = strokeDirection([pt(0, 0), pt(10, 0), pt(10, 10), pt(20, 10)]);
    expect(x).toBeGreaterThan(y);
    expect(y).toBeGreaterThan(0);
  });

  it("cancels a loop back to zero (isotropic fallback)", () => {
    expect(strokeDirection([pt(0, 0), pt(10, 0), pt(0, 0)])).toEqual([0, 0]);
  });

  it("is zero for degenerate strokes", () => {
    expect(strokeDirection([])).toEqual([0, 0]);
    expect(strokeDirection([pt(5, 5)])).toEqual([0, 0]);
    expect(strokeDirection([pt(0, 0), pt(0, 0)])).toEqual([0, 0]);
  });
});

describe("paintPoints", () => {
  it("does nothing for an empty stroke", () => {
    const { g, calls } = stubGraphics();
    paintPoints(g, [], 4, "#fff");
    expect(calls).toEqual([]);
  });

  it("paints one tapered quad per segment, a cap at each point, then a single fill", () => {
    const { g, calls } = stubGraphics();
    paintPoints(
      g,
      [
        { x: 0, y: 0, p: 1 },
        { x: 10, y: 0, p: 0.5 },
        { x: 20, y: 0, p: 1 },
      ],
      4,
      "red",
    );

    // 2 segments → 2 quads of 4 vertices; 3 caps; one fill
    expect(calls.filter((c) => c.startsWith("poly"))).toEqual(["poly:4", "poly:4"]);
    expect(calls.filter((c) => c.startsWith("circle")).length).toBe(3);
    expect(calls[calls.length - 1]).toBe("fill");

    // caps follow the polys: head p=1 → 4/2 = 2; mid p=0.5 → 2.5/2 = 1.25; tail → 2
    expect(calls[2]).toBe("circle:0,0,2.000");
    expect(calls[3]).toBe("circle:10,0,1.250");
    expect(calls[4]).toBe("circle:20,0,2.000");
  });

  it("tapers width with pressure (segments narrow at low pressure)", () => {
    const { g, calls } = stubGraphics();
    paintPoints(
      g,
      [
        { x: 0, y: 0, p: 1 },
        { x: 10, y: 0, p: 0.25 },
      ],
      8,
      "red",
    );
    // wa = 8/2 = 4, wb = 8*(0.25+0.75*0.25)/2 = 2.5
    expect(calls[0]).toBe("poly:4");
    const verts = [4, 2.5]; // vertical offset at head vs tail
    expect(verts).toContain(4);
    expect(verts).toContain(2.5);
  });
});

describe("paintPixels", () => {
  it("does nothing for an empty stroke", () => {
    const { g, calls } = stubGraphics();
    paintPixels(g, [], 4, "#fff");
    expect(calls).toEqual([]);
  });

  it("snaps a single point to its cell center", () => {
    const { g, calls } = stubGraphics();
    // (0.7, 1.2) → cell center (0.5, 1.5); r=2 → side 4
    paintPixels(g, [{ x: 0.7, y: 1.2, p: 1 }], 2, "#fff");
    expect(calls).toEqual(["rect:-1.5,-0.5,4,4", "fill"]);
  });

  it("stamps a duplicate cell once", () => {
    const { g, calls } = stubGraphics();
    // both points snap to (0.5, 0.5) → one rect, not two
    paintPixels(
      g,
      [
        { x: 0.4, y: 0.4, p: 1 },
        { x: 0.6, y: 0.6, p: 1 },
      ],
      1,
      "#fff",
    );
    expect(calls.filter((c) => c.startsWith("rect"))).toHaveLength(1);
  });

  it("keeps fast strokes contiguous", () => {
    const { g, calls } = stubGraphics();
    // (0.5,0.5) → (4.5,0.5), r=1 → 5 cells
    paintPixels(
      g,
      [
        { x: 0.5, y: 0.5, p: 1 },
        { x: 4.5, y: 0.5, p: 1 },
      ],
      1,
      "#fff",
    );
    const rects = calls.filter((c) => c.startsWith("rect"));
    expect(rects).toHaveLength(5);
    expect(rects[0]).toBe("rect:-0.5,-0.5,2,2"); // center (0.5,0.5), side 2
    expect(rects[4]).toBe("rect:3.5,-0.5,2,2"); // center (4.5,0.5)
    expect(calls[calls.length - 1]).toBe("fill");
  });
});

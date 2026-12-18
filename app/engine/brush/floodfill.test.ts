import { describe, expect, it } from "vitest";
import { computeFillSpans, floodFill, inkMaskFromPixels, rasterizeStrokes, type RasterStroke } from "./floodfill";
import { widthFor } from "./geometry";
import type { Instruction } from "~/engine/schema";

const W = 120;
const H = 100;

function line(x1: number, y1: number, x2: number, y2: number): Instruction {
  return { a: "line", x1, y1, x2, y2 };
}

function stroke(instructions: Instruction[], config: RasterStroke["config"] = { radius: 4 }): RasterStroke {
  return { config, instructions };
}

/** True when (x, y) falls inside one of the [y, xStart, xLength] spans. */
function covered(spans: number[][], x: number, y: number): boolean {
  return spans.some(([sy, x0, len]) => sy === y && x >= x0 && x < x0 + len);
}

/** Four lines forming a closed 80x80 rectangle border from (10,10) to (90,90). */
function closedRect(): RasterStroke[] {
  return [
    stroke([line(10, 10, 90, 10)]),
    stroke([line(90, 10, 90, 90)]),
    stroke([line(90, 90, 10, 90)]),
    stroke([line(10, 90, 10, 10)]),
  ];
}

describe("rasterizeStrokes", () => {
  it("rasterizes a point stroke to a disc of the configured diameter", () => {
    // radius 10 at full pressure -> widthFor(1, 10) = 10 -> disc radius 5.
    const mask = rasterizeStrokes([stroke([{ a: "p", x: 50, y: 50, p: 1 }], { radius: 10 })], W, H);
    const at = (x: number, y: number) => mask[y * W + x];
    expect(at(50, 50)).toBe(1);
    expect(at(45, 50)).toBe(1); // exactly on the rim
    expect(at(55, 50)).toBe(1);
    expect(at(50, 45)).toBe(1);
    expect(at(50, 55)).toBe(1);
    expect(at(44, 50)).toBe(0); // one past the rim
    expect(at(56, 50)).toBe(0);
  });

  it("erase strokes clear the cells they cover", () => {
    const barrier = stroke([line(0, 50, 120, 50)]);
    const eraser = stroke([line(60, 45, 60, 55)], { radius: 8, erase: true });
    const mask = rasterizeStrokes([barrier, eraser], W, H);
    expect(mask[50 * W + 20]).toBe(1); // barrier away from the gap
    expect(mask[50 * W + 60]).toBe(0); // gap cleared by the eraser
  });
});

describe("floodFill", () => {
  it("fills the interior of a closed rectangle without including the border", () => {
    const spans = computeFillSpans(closedRect(), W, H, 50, 50);
    expect(spans.length).toBeGreaterThan(0);
    expect(covered(spans, 50, 50)).toBe(true); // interior
    expect(covered(spans, 50, 10)).toBe(false); // border line is ink, not fill
    expect(covered(spans, 10, 50)).toBe(false); // border line is ink, not fill
  });

  it("fills the interior of a closed rect instruction without including the border", () => {
    const rect = [stroke([{ a: "rect", x: 10, y: 10, w: 80, h: 80 }])];
    const spans = computeFillSpans(rect, W, H, 50, 50);
    expect(spans.length).toBeGreaterThan(0);
    expect(covered(spans, 50, 50)).toBe(true); // interior
    expect(covered(spans, 50, 10)).toBe(false); // top border is ink, not fill
    expect(covered(spans, 90, 50)).toBe(false); // right border is ink, not fill
    expect(covered(spans, 5, 5)).toBe(false); // exterior is walled off
  });

  it("leaves no cell gaps along a zero-pressure diagonal stroke", () => {
    // Zero pressure gives the smallest discs of any stroke (radius/4 across). Every
    // cell within one disc radius of the segment must be inked, or the barrier leaks.
    const diagonal = stroke(
      [
        { a: "p", x: 0, y: 0, p: 0 },
        { a: "p", x: 60, y: 60, p: 0 },
      ],
      { radius: 10 },
    );
    const mask = rasterizeStrokes([diagonal], W, H);
    const r = widthFor(0, 10) / 2; // 1.25: smallest disc radius along the stroke
    const len = Math.hypot(60, 60);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const proj = (x + y) / Math.SQRT2; // projection onto the (1,1)/sqrt(2) direction
        let dist: number;
        if (proj <= 0) dist = Math.hypot(x, y);
        else if (proj >= len) dist = Math.hypot(x - 60, y - 60);
        else dist = Math.abs(x - y) / Math.SQRT2;
        if (dist <= r) {
          expect(mask[y * W + x], `cell (${x},${y})`).toBe(1);
        }
      }
    }
  });

  it("fills an open U-shape through the opening (connected region)", () => {
    const u = [stroke([line(10, 90, 10, 20)]), stroke([line(10, 90, 90, 90)]), stroke([line(90, 90, 90, 20)])];
    const spans = computeFillSpans(u, W, H, 50, 60);
    expect(covered(spans, 50, 60)).toBe(true); // inside the cup
    expect(covered(spans, 50, 15)).toBe(true); // through the top opening
    expect(covered(spans, 50, 5)).toBe(true); // outside, connected via the gap
  });

  it("returns no spans when the seed is already inked", () => {
    const inked = [stroke([{ a: "p", x: 50, y: 50, p: 1 }], { radius: 10 })];
    expect(computeFillSpans(inked, W, H, 50, 50)).toEqual([]);
  });

  it("returns no spans for an out-of-bounds seed", () => {
    expect(computeFillSpans([], W, H, -1, 50)).toEqual([]);
    expect(computeFillSpans([], W, H, 50, H)).toEqual([]);
  });

  it("passes through a barrier reopened by an eraser stroke", () => {
    const barrier = stroke([line(0, 50, 120, 50)]);
    const eraser = stroke([line(60, 40, 60, 60)], { radius: 8, erase: true });

    // Control: with the barrier intact, the region above is walled off from the seed.
    const walled = computeFillSpans([barrier], W, H, 60, 70);
    expect(covered(walled, 60, 70)).toBe(true);
    expect(covered(walled, 60, 30)).toBe(false);

    // The eraser reopens the barrier: the fill now reaches both sides.
    const spans = computeFillSpans([barrier, eraser], W, H, 60, 70);
    expect(covered(spans, 60, 70)).toBe(true); // below the barrier
    expect(covered(spans, 60, 30)).toBe(true); // above the barrier, via the erased gap
  });

  it("returns row-major, non-overlapping spans clipped to the artboard", () => {
    const spans = computeFillSpans(closedRect(), W, H, 50, 50);
    for (let i = 1; i < spans.length; i++) {
      const [py, px0] = spans[i - 1];
      const [cy, cx0] = spans[i];
      // Rows never decrease; same-row spans never overlap.
      expect(cy >= py).toBe(true);
      if (cy === py) expect(cx0).toBeGreaterThanOrEqual(px0 + spans[i - 1][2]);
    }
    for (const [y, x0, len] of spans) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(H);
      expect(x0).toBeGreaterThanOrEqual(0);
      expect(x0 + len).toBeLessThanOrEqual(W);
      expect(len).toBeGreaterThan(0);
    }
  });

  it("inkMaskFromPixels marks any non-transparent pixel as a barrier", () => {
    const pixels = new Uint8ClampedArray(4 * 4); // 2x2 RGBA
    pixels[3] = 255; // (0,0) opaque
    pixels[7] = 1; // (1,0) faintly opaque
    // (0,1) and (1,1) stay fully transparent

    const mask = inkMaskFromPixels(pixels, 2, 2, 2, 2);

    expect(Array.from(mask)).toEqual([1, 1, 0, 0]);
  });

  it("inkMaskFromPixels clamps a smaller buffer instead of reading past its end", () => {
    // The texture can lag the artboard dims; the mask must stay fully allocated and
    // treat unreadable cells as clear rather than throwing.
    const pixels = new Uint8ClampedArray(4 * 4); // 2x2 RGBA
    pixels[3] = 255;

    const mask = inkMaskFromPixels(pixels, 2, 2, 4, 4);

    expect(mask).toHaveLength(16);
    expect(mask[0]).toBe(1);
    expect(mask[15]).toBe(0);
    expect(mask.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it("floodFill works standalone on a hand-built mask", () => {
    const mask = new Uint8Array(W * H);
    for (let x = 10; x <= 90; x++) {
      mask[10 * W + x] = 1;
      mask[90 * W + x] = 1;
    }
    for (let y = 10; y <= 90; y++) {
      mask[y * W + 10] = 1;
      mask[y * W + 90] = 1;
    }
    const spans = floodFill(mask, W, H, 50, 50);
    expect(covered(spans, 50, 50)).toBe(true);
    expect(covered(spans, 50, 10)).toBe(false);
    // The exterior is a separate region and must not be filled.
    expect(covered(spans, 5, 5)).toBe(false);
  });
});
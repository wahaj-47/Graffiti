import { describe, expect, it } from "vitest";
import { sprayDots } from "./spray";
import type { StrokePoint } from "~/engine/brush/geometry";

/** A straight horizontal path of `n` points spaced `gap` apart. */
const line = (n: number, gap: number): StrokePoint[] =>
  Array.from({ length: n }, (_, i) => ({ x: i * gap, y: 0, p: 1 }));

describe("sprayDots", () => {
  it("is deterministic for the same input", () => {
    expect(sprayDots(line(12, 5), 20, 0.42)).toEqual(sprayDots(line(12, 5), 20, 0.42));
  });

  it("produces a different cloud for a different seed", () => {
    expect(sprayDots(line(12, 5), 20, 0.1)).not.toEqual(sprayDots(line(12, 5), 20, 0.9));
  });

  it("is denser for slow (packed) than fast (spread) movement of equal length", () => {
    const slow = sprayDots(line(50, 2), 20, 0.5); // ~98px, 2px spacing
    const fast = sprayDots(line(5, 25), 20, 0.5); // ~100px, 25px spacing
    expect(slow.length).toBeGreaterThan(fast.length);
  });

  it("emits a visible dab for a single stationary point", () => {
    expect(sprayDots([{ x: 5, y: 5, p: 1 }], 20, 0.5).length).toBeGreaterThan(0);
  });

  it("returns empty for no points or a non-positive radius", () => {
    expect(sprayDots([], 20, 0.5)).toEqual([]);
    expect(sprayDots(line(5, 5), 0, 0.5)).toEqual([]);
    expect(sprayDots(line(5, 5), -3, 0.5)).toEqual([]);
    expect(sprayDots(line(5, 5), NaN, 0.5)).toEqual([]);
  });

  it("keeps dots finite, within the brush footprint, and alpha in [0, 1]", () => {
    const pts = line(30, 4);
    const dots = sprayDots(pts, 20, 0.33);
    const minX = Math.min(...pts.map((p) => p.x)) - 20;
    const maxX = Math.max(...pts.map((p) => p.x)) + 20;
    for (const d of dots) {
      expect(Number.isFinite(d.x)).toBe(true);
      expect(Number.isFinite(d.y)).toBe(true);
      expect(d.r).toBeGreaterThan(0);
      expect(d.a).toBeGreaterThanOrEqual(0);
      expect(d.a).toBeLessThanOrEqual(1);
      expect(d.x).toBeGreaterThanOrEqual(minX);
      expect(d.x).toBeLessThanOrEqual(maxX);
    }
  });

  it("caps the dot total on a pathologically long stroke", () => {
    const dots = sprayDots(line(2000, 50), 20, 0.5, { maxSamples: 100 });
    // maxSamples bounds centreline samples, so the total stays bounded.
    expect(dots.length).toBeLessThan(2000 * 24);
  });
});
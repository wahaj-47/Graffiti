import { describe, expect, it } from "vitest";
import type { StrokePoint } from "~/engine/brush/geometry";
import { stampPlacements } from "~/engine/brushes/stamp";

const pt = (x: number, y: number): StrokePoint => ({ x, y, p: 1 });

describe("stampPlacements", () => {
  it("returns no stamps for empty input or a non-positive radius", () => {
    expect(stampPlacements([], 8)).toEqual([]);
    expect(stampPlacements([pt(0, 0)], 0)).toEqual([]);
    expect(stampPlacements([pt(0, 0)], Number.NaN)).toEqual([]);
  });

  it("stamps a single point once", () => {
    expect(stampPlacements([pt(5, 7)], 8)).toEqual([{ x: 5, y: 7, radius: 8 }]);
  });

  it("places stamps at regular spacing along a straight line", () => {
    // radius 8 => spacing max(1, 8/4) = 2; path (0,0)->(10,0)
    const stamps = stampPlacements([pt(0, 0), pt(10, 0)], 8);
    expect(stamps.map((s) => s.x)).toEqual([0, 2, 4, 6, 8, 10]);
    for (const s of stamps) {
      expect(s.y).toBe(0);
      expect(s.radius).toBe(8);
    }
  });

  it("gives every stamp the brush radius", () => {
    const stamps = stampPlacements([pt(0, 0), pt(20, 0), pt(20, 20)], 5);
    expect(stamps.every((s) => s.radius === 5)).toBe(true);
    expect(stamps.length).toBeGreaterThan(1);
  });

  it("is deterministic for the same input", () => {
    const path = [pt(0, 0), pt(13, 4), pt(30, 4)];
    expect(stampPlacements(path, 6)).toEqual(stampPlacements(path, 6));
  });

  it("reaches the end of a short stroke (shorter than one spacing)", () => {
    // radius 8 => spacing 2; a 1-unit stroke must still show start + end.
    const stamps = stampPlacements([pt(0, 0), pt(1, 0)], 8);
    expect(stamps[0].x).toBe(0);
    expect(stamps[stamps.length - 1].x).toBe(1);
    expect(stamps.length).toBe(2);
  });

  it("bounds the stamp count on very long strokes", () => {
    const far = [pt(0, 0), pt(1000, 0)];
    const stamps = stampPlacements(far, 1, { maxStamps: 10 });
    expect(stamps.length).toBeGreaterThan(0);
    expect(stamps.length).toBeLessThanOrEqual(12); // ~maxStamps intervals + endpoint
  });

  it("honours an explicit spacing", () => {
    const stamps = stampPlacements([pt(0, 0), pt(10, 0)], 8, { spacing: 5 });
    expect(stamps.map((s) => s.x)).toEqual([0, 5, 10]);
  });
});
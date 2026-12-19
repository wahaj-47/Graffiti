import { describe, expect, it } from "vitest";
import { angleDelta, boundingBox, pivotPosition } from "./transforms";

describe("angleDelta", () => {
  it("wraps to [-π, π]", () => {
    expect(angleDelta(0.1, -0.1)).toBeCloseTo(-0.2, 5);
    expect(angleDelta(3.0, -3.0)).toBeCloseTo(2 * Math.PI - 6, 5); // ≈ 0.283
    expect(angleDelta(Math.PI / 2, -Math.PI / 2)).toBe(-Math.PI);
  });
});

describe("boundingBox", () => {
  it("computes the bounds of scattered points", () => {
    expect(boundingBox([{ x: 1, y: 2 }, { x: 3, y: 0 }, { x: 2, y: 5 }])).toEqual({
      x: 1,
      y: 0,
      width: 2,
      height: 5,
    });
  });
});

describe("pivotPosition", () => {
  it("keeps the local center under the screen center at π/2", () => {
    // R(π/2)·(2·(10,20)) = (-40, 20) → position = (100,50) − (−40,20) = (140,30)
    const p = pivotPosition({ x: 100, y: 50 }, 2, { x: 10, y: 20 }, Math.PI / 2);
    expect(p.x).toBeCloseTo(140, 5);
    expect(p.y).toBeCloseTo(30, 5);
  });
});
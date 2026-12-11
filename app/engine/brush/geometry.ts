import type { Graphics } from "pixi.js";
import type { Instruction } from "~/engine/schema";

export interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

/** Pressure -> stroke width. Mouse reports 0.5, so a plain mouse gets a mid-width stroke. */
export function widthFor(pressure: number, radius: number, minFactor = 0.25): number {
  return radius * (minFactor + (1 - minFactor) * pressure);
}

export function points(instructions: Instruction[]): StrokePoint[] {
  const out: StrokePoint[] = [];
  for (const i of instructions) {
    if (i.a === "p") out.push({ x: i.x, y: i.y, p: i.p });
  }
  return out;
}

/**
 * Pressure-varying ribbon: one tapered quad per segment plus a round cap at every
 * point, all filled in a single `fill()` so the stroke composites as one shape.
 */
export function paintPoints(g: Graphics, pts: StrokePoint[], radius: number, color: string): void {
  if (pts.length === 0) return;

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const wa = widthFor(a.p, radius) / 2;
    const wb = widthFor(b.p, radius) / 2;

    g.poly([
      a.x + nx * wa,
      a.y + ny * wa,
      b.x + nx * wb,
      b.y + ny * wb,
      b.x - nx * wb,
      b.y - ny * wb,
      a.x - nx * wa,
      a.y - ny * wa,
    ]);
  }

  for (const pt of pts) {
    g.circle(pt.x, pt.y, widthFor(pt.p, radius) / 2);
  }

  g.fill({ color, alpha: 1 });
}

import type { Graphics } from "pixi.js";
import type { Instruction } from "~/engine/schema";
import type { SprayDot } from "~/engine/brushes/spray";

export interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

/**
 * Pressure -> stroke width, lerped from a 25% floor at zero pressure up to
 * full width at full pressure. Mouse/touch record pressure 1 (see pressureFor),
 * so they draw at the configured width; only the pen varies.
 */
export function widthFor(pressure: number, radius: number, minFactor = 0.25): number {
  return radius * (minFactor + (1 - minFactor) * pressure);
}

/**
 * Pressure to record for a pointer event. Only the pen reports meaningful
 * pressure; mouse and touch input draw at full size, matching modern paint apps.
 */
export function pressureFor(pointerType: string | undefined, pressure: number): number {
  return pointerType === "pen" ? pressure : 1;
}

export function points(instructions: Instruction[]): StrokePoint[] {
  const out: StrokePoint[] = [];
  for (const i of instructions) {
    if (i.a === "p") out.push({ x: i.x, y: i.y, p: i.p });
  }
  return out;
}

/**
 * Unit drag direction for grain streaks: the mean of per-segment unit directions, so
 * jitter averages out and a loop cancels to zero. Deterministic from synced geometry —
 * every client streaks the same way. `[0, 0]` means "degenerate stroke: render isotropic".
 */
export function strokeDirection(pts: StrokePoint[]): [number, number] {
  let x = 0;
  let y = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x;
    const dy = pts[i].y - pts[i - 1].y;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      x += dx / len;
      y += dy / len;
    }
  }
  const n = Math.hypot(x, y);
  return n > 1e-9 ? [x / n, y / n] : [0, 0];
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

/**
 * Draw a seeded spray dot cloud. Dots are bucketed into a small number of alpha levels
 * and each bucket is filled once, so overlaps across buckets darken (accumulation) while
 * the shape inside a bucket stays clean.
 */
export function paintSpray(g: Graphics, dots: SprayDot[], color: string): void {
  if (dots.length === 0) return;
  const LEVELS = 12;
  const buckets: SprayDot[][] = Array.from({ length: LEVELS }, () => []);
  for (const d of dots) {
    const lvl = Math.min(LEVELS - 1, Math.max(0, Math.floor(d.a * LEVELS)));
    buckets[lvl].push(d);
  }
  for (let lvl = 0; lvl < LEVELS; lvl++) {
    const bucket = buckets[lvl];
    if (bucket.length === 0) continue;
    g.beginPath();
    for (const d of bucket) g.circle(d.x, d.y, d.r);
    g.fill({ color, alpha: (lvl + 0.5) / LEVELS });
  }
}

/**
 * Pixel-art stamps: axis-aligned squares of side 2*radius centered on 1-unit
 * cell centers, with interpolation between consecutive points so fast strokes
 * stay contiguous. Each cell is stamped at most once — overlapping stamps
 * would double-blend at opacity < 1.
 */
export function paintPixels(g: Graphics, pts: StrokePoint[], radius: number, color: string): void {
  if (pts.length === 0) return;

  const stamped = new Set<string>();
  const snap = (x: number, y: number): [number, number] => [Math.floor(x) + 0.5, Math.floor(y) + 0.5];
  const stamp = (cx: number, cy: number) => {
    const key = `${cx},${cy}`;
    if (stamped.has(key)) return;
    stamped.add(key);
    g.rect(cx - radius, cy - radius, 2 * radius, 2 * radius);
  };

  const [ax, ay] = snap(pts[0].x, pts[0].y);
  stamp(ax, ay);
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = snap(pts[i - 1].x, pts[i - 1].y);
    const [bx, by] = snap(pts[i].x, pts[i].y);
    // cap bounds one-event work at extreme zoom-out; gaps only past dist > cap * 2 * radius
    const steps = Math.min(100_000, Math.max(1, Math.ceil(Math.hypot(bx - px, by - py) / 0.5)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const [cx, cy] = snap(px + (bx - px) * t, py + (by - py) * t);
      stamp(cx, cy);
    }
  }

  g.fill({ color, alpha: 1 });
}

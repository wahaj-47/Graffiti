import type { StrokePoint } from "~/engine/brush/geometry";

export interface Stamp {
  x: number;
  y: number;
  /** World-space radius of the stamped impression (the brush radius). */
  radius: number;
}

export interface StampOptions {
  /** Distance between stamps along the path. Default `max(1, radius / 4)`. */
  spacing?: number;
  /** Ceiling on stamp count; spacing grows to stay under it on long strokes. Default 4000. */
  maxStamps?: number;
}

const DEFAULT_MAX_STAMPS = 4000;

/**
 * Deterministic stamp placements for a stroke path.
 *
 * The path is walked and a stamp is dropped every `spacing` world units, so the
 * tip is reproduced at a constant density regardless of pointer speed (the
 * Photoshop stamping model). Spacing grows if needed to keep the count under
 * `maxStamps`, and a final stamp guarantees short strokes still reach their end.
 *
 * Pure and Pixi-free: the same path always yields the same placements, so every
 * collaborator renders an identical stroke from the same synced data.
 */
export function stampPlacements(points: StrokePoint[], radius: number, opts: StampOptions = {}): Stamp[] {
  if (points.length === 0 || !(radius > 0)) return [];

  const maxStamps = opts.maxStamps ?? DEFAULT_MAX_STAMPS;

  // Total path length, so spacing can grow to bound the stamp count.
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }

  const desired = opts.spacing && opts.spacing > 0 ? opts.spacing : Math.max(1, radius / 4);
  const spacing = Math.max(desired, total / maxStamps);

  const stamps: Stamp[] = [{ x: points[0].x, y: points[0].y, radius }];
  if (points.length === 1) return stamps;

  // Walk each segment, emitting a stamp whenever `spacing` of path is covered.
  let carry = 0; // path distance since the last emitted stamp
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    let pos = 0;
    while (pos < len) {
      const toStamp = spacing - carry;
      if (toStamp <= len - pos) {
        pos += toStamp;
        stamps.push({ x: a.x + dx * (pos / len), y: a.y + dy * (pos / len), radius });
        carry = 0;
      } else {
        carry += len - pos;
        pos = len;
      }
    }
  }

  // Guarantee the stroke reaches its endpoint (matters for strokes shorter than `spacing`).
  const last = points[points.length - 1];
  const prev = stamps[stamps.length - 1];
  if (Math.hypot(last.x - prev.x, last.y - prev.y) > 0.001) {
    stamps.push({ x: last.x, y: last.y, radius });
  }

  return stamps;
}
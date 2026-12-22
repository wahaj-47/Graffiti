import type { StrokePoint } from "~/engine/brush/geometry";

export interface SprayDot {
  x: number;
  y: number;
  /** Dot radius in world units. */
  r: number;
  /** 0..1 opacity for this dot; the renderer buckets these for accumulation. */
  a: number;
}

export interface SprayOptions {
  /** Centreline resample step. Default `max(2, radius / 4)`. */
  step?: number;
  /** Gaussian spread of dots around the centreline. Default `radius / 2.5`. */
  sigma?: number;
  /** Dots per sample at `refSpacing`. Default 4. */
  baseDots?: number;
  /** Point spacing that yields `baseDots`; smaller spacing = slower = denser. Default 4. */
  refSpacing?: number;
  minDots?: number;
  maxDots?: number;
  /** Default `max(1, radius / 10)`. */
  dotRadius?: number;
  alphaCenter?: number;
  alphaEdge?: number;
  /** Hard ceiling on centreline samples for pathologically long strokes. Default 2000. */
  maxSamples?: number;
}

const DEFAULTS: Required<SprayOptions> = {
  step: 0, // 0 => derive from radius
  sigma: 0, // 0 => derive from radius
  baseDots: 4,
  refSpacing: 4,
  minDots: 1,
  maxDots: 24,
  dotRadius: 0, // 0 => derive from radius
  alphaCenter: 0.5,
  alphaEdge: 0.06,
  maxSamples: 2000,
};

/** mulberry32: small, fast, fully deterministic PRNG. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One standard-normal variate via Box–Muller. */
function gaussian(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng(); // log(0) guard
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * A deterministic spray dot cloud for a stroke path.
 *
 * The path is resampled to a fine centreline (so the trail stays connected at any
 * speed); dot count per sample scales inversely with the local point spacing, so
 * slow/packed movement lands dense and fast/spread movement lands sparse — that is
 * the faked accumulation. Each dot is offset from the centreline by a seeded
 * Gaussian, giving a dense core and a sparse, soft fringe (softness from density
 * falloff, not per-dot blur).
 *
 * Pure and Pixi-free: same `(points, radius, seed)` always yields the same dots, so
 * every collaborator renders an identical cloud from the same synced data.
 *
 * @param seed `[0, 1)` — typically `strokeSeed(strokeId)`.
 */
export function sprayDots(points: StrokePoint[], radius: number, seed: number, opts: SprayOptions = {}): SprayDot[] {
  if (points.length === 0 || !(radius > 0)) return [];
  const o: Required<SprayOptions> = { ...DEFAULTS, ...opts };
  const step = o.step > 0 ? o.step : Math.max(2, radius / 4);
  const sigma = o.sigma > 0 ? o.sigma : radius / 2.5;
  const dotRadius = o.dotRadius > 0 ? o.dotRadius : Math.max(1, radius / 10);

  // Bound sample count so a huge stroke can't explode the dot total.
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  const effStep = Math.max(step, total / o.maxSamples);

  const rng = mulberry32((seed * 4294967296) >>> 0);
  const dots: SprayDot[] = [];

  const emit = (cx: number, cy: number, spacing: number): void => {
    const k = clamp(Math.round(o.baseDots * (o.refSpacing / Math.max(spacing, 0.001))), o.minDots, o.maxDots);
    for (let i = 0; i < k; i++) {
      const dx = gaussian(rng) * sigma;
      const dy = gaussian(rng) * sigma;
      const mag = Math.hypot(dx, dy);
      if (mag > radius) continue; // outside the brush footprint
      const t = mag / radius;
      const jitter = 0.75 + 0.5 * rng();
      dots.push({
        x: cx + dx,
        y: cy + dy,
        r: dotRadius,
        a: clamp((o.alphaCenter + (o.alphaEdge - o.alphaCenter) * t) * jitter, 0, 1),
      });
    }
  };

  if (points.length === 1) {
    emit(points[0].x, points[0].y, o.refSpacing); // stationary dab
    return dots;
  }

  let lastSpacing = o.refSpacing;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    lastSpacing = len;
    const steps = Math.max(1, Math.ceil(len / effStep));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      emit(a.x + dx * t, a.y + dy * t, len);
    }
  }
  const last = points[points.length - 1];
  emit(last.x, last.y, lastSpacing);

  return dots;
}
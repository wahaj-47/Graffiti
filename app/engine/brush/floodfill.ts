import { widthFor } from "./geometry";
import type { Instruction } from "~/engine/schema";

/** One committed stroke's raster inputs: its tunables plus its geometry. */
export interface RasterStroke {
  config: { id?: string; radius?: number; erase?: boolean };
  instructions: Instruction[];
}

const DEFAULT_RADIUS = 10;

/**
 * Rasterizes strokes into a 0/1 ink mask over the artboard (1 = inked), mirroring
 * how `paintPoints` covers a ribbon: a disc of `widthFor(p, radius) / 2` stamped at
 * every point and at fine steps (~radius/4) along each segment, so the union of discs
 * approximates the tapered ribbon without exact quad math. Erase strokes clear cells.
 */
export function rasterizeStrokes(strokes: RasterStroke[], width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);

  for (const stroke of strokes) {
    const radius = stroke.config.radius ?? DEFAULT_RADIUS;
    const value = stroke.config.erase ? 0 : 1;

    for (const inst of stroke.instructions) {
      if (inst.a === "p") continue; // points handled below
      rasterizeShape(mask, width, height, inst, radius, value);
    }

    // Point ribbon: discs at every recorded point plus fine steps between neighbours.
    const pts = stroke.instructions.filter((i): i is { a: "p"; x: number; y: number; p: number } => i.a === "p");
    for (let i = 0; i < pts.length; i++) {
      stampDisc(mask, width, height, pts[i].x, pts[i].y, widthFor(pts[i].p, radius) / 2, value);
      const next = pts[i + 1];
      if (!next) continue;
      const dx = next.x - pts[i].x;
      const dy = next.y - pts[i].y;
      const len = Math.hypot(dx, dy);
      // Stamp spacing must never exceed the smallest disc diameter along the segment.
      // The smallest disc occurs at zero pressure: widthFor(0, radius) = radius/4 across,
      // i.e. radius/8 in radius. Spacing equal to that diameter let a near-zero-pressure
      // pen stroke rasterize with 1-cell gaps through which fills leaked via visually-solid
      // ink, so step stays at radius/8 (pressure only widens discs, never narrows them),
      // floored at 0.5px for degenerate radii.
      const step = Math.max(0.5, radius / 8);
      const steps = Math.floor(len / step);
      for (let s = 1; s <= steps; s++) {
        const t = (s * step) / len;
        stampDisc(mask, width, height, pts[i].x + dx * t, pts[i].y + dy * t, widthFor(pts[i].p + (next.p - pts[i].p) * t, radius) / 2, value);
      }
    }
  }

  return mask;
}

/** Outlines/thin fills for the non-"p" instruction kinds, centred on the path at `radius` width. */
function rasterizeShape(mask: Uint8Array, width: number, height: number, inst: Instruction, radius: number, value: number): void {
  const half = widthFor(1, radius) / 2;
  const step = Math.max(0.5, radius / 4);

  const segment = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len === 0) {
      stampDisc(mask, width, height, x1, y1, half, value);
      return;
    }
    const steps = Math.max(1, Math.floor(len / step));
    for (let s = 0; s <= steps; s++) {
      const t = (s * step) / len;
      stampDisc(mask, width, height, x1 + dx * t, y1 + dy * t, half, value);
    }
  };

  if (inst.a === "line") {
    segment(inst.x1, inst.y1, inst.x2, inst.y2);
    return;
  }

  if (inst.a === "rect") {
    const { x, y, w, h } = inst;
    segment(x, y, x + w, y);
    segment(x + w, y, x + w, y + h);
    segment(x + w, y + h, x, y + h);
    segment(x, y + h, x, y);
    return;
  }

  if (inst.a === "ellipse") {
    const cx = inst.x + inst.w / 2;
    const cy = inst.y + inst.h / 2;
    const rx = inst.w / 2;
    const ry = inst.h / 2;
    // Sample the perimeter densely enough that consecutive discs always overlap.
    const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry))); // Ramanujan
    const steps = Math.max(32, Math.ceil(perimeter / step));
    let px = cx + rx;
    let py = cy;
    for (let s = 1; s <= steps; s++) {
      const angle = (s / steps) * Math.PI * 2;
      const x = cx + rx * Math.cos(angle);
      const y = cy + ry * Math.sin(angle);
      segment(px, py, x, y);
      px = x;
      py = y;
    }
  }
}

function stampDisc(mask: Uint8Array, width: number, height: number, cx: number, cy: number, r: number, value: number): void {
  if (r <= 0) return;
  const r2 = r * r;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(height - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = y * width;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) mask[row + x] = value;
    }
  }
}

/**
 * 4-connected scanline flood fill from the seed cell. Returns `[y, xStart, xLength]`
 * spans in row-major order, clipped to the artboard. Empty when the seed is out of
 * bounds or already inked (clicking on a stroke is a no-op).
 */
export function floodFill(mask: Uint8Array, width: number, height: number, seedX: number, seedY: number): number[][] {
  const sx = Math.floor(seedX);
  const sy = Math.floor(seedY);
  if (sx < 0 || sx >= width || sy < 0 || sy >= height) return [];
  const seed = sy * width + sx;
  if (mask[seed]) return [];

  const visited = new Uint8Array(width * height);
  visited[seed] = 1;

  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = seed;

  while (head < tail) {
    const idx = queue[head++];
    const y = Math.floor(idx / width);
    const x = idx - y * width;

    // Extend the scanline left and right, visiting every uninked neighbour cell.
    if (x > 0) {
      const left = idx - 1;
      if (!mask[left] && !visited[left]) {
        visited[left] = 1;
        queue[tail++] = left;
      }
    }
    if (x < width - 1) {
      const right = idx + 1;
      if (!mask[right] && !visited[right]) {
        visited[right] = 1;
        queue[tail++] = right;
      }
    }
    if (y > 0) {
      const up = idx - width;
      if (!mask[up] && !visited[up]) {
        visited[up] = 1;
        queue[tail++] = up;
      }
    }
    if (y < height - 1) {
      const down = idx + width;
      if (!mask[down] && !visited[down]) {
        visited[down] = 1;
        queue[tail++] = down;
      }
    }
  }

  const spans: number[][] = [];
  for (let y = 0; y < height; y++) {
    let x = 0;
    const row = y * width;
    while (x < width) {
      if (visited[row + x]) {
        const x0 = x;
        while (x < width && visited[row + x]) x++;
        spans.push([y, x0, x - x0]);
      } else {
        x++;
      }
    }
  }
  return spans;
}

/** Rasterizes the layer's strokes and flood-fills the enclosed region at the seed. */
export function computeFillSpans(strokes: RasterStroke[], width: number, height: number, seedX: number, seedY: number): number[][] {
  return floodFill(rasterizeStrokes(strokes, width, height), width, height, seedX, seedY);
}

/**
 * Builds a 0/1 ink barrier mask from RGBA pixel data: a cell is inked when its alpha is
 * non-zero, so the barrier is exactly the extent of the visible ink — antialiased edges,
 * stroke opacity and erase composites all land where the user actually sees them.
 *
 * `pixelsWidth`/`pixelsHeight` are the source buffer's dimensions, which can lag the
 * requested `width`/`height` (a texture rebuilt a frame late after a canvas resize).
 * Cells the buffer cannot cover are treated as clear rather than read out of bounds.
 */
export function inkMaskFromPixels(
  pixels: Uint8ClampedArray | Uint8Array,
  pixelsWidth: number,
  pixelsHeight: number,
  width: number,
  height: number,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  const readableWidth = Math.min(pixelsWidth, width);
  const readableHeight = Math.min(pixelsHeight, height);

  for (let y = 0; y < readableHeight; y++) {
    const srcRow = y * pixelsWidth;
    const dstRow = y * width;
    for (let x = 0; x < readableWidth; x++) {
      if (pixels[srcRow + x * 4 + 3] !== 0) mask[dstRow + x] = 1;
    }
  }

  return mask;
}
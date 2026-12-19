export interface Point {
  x: number;
  y: number;
}

/** Shortest signed rotation from `from` to `to`, wrapped into [-π, π]. */
export function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function boundingBox(points: Point[]): { x: number; y: number; width: number; height: number } {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Horizontal mirror of a rect about the y-axis; the rect itself when not flipped. */
export function mirroredRect(
  rect: { x: number; y: number; width: number; height: number },
  flipped: boolean,
): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return flipped ? { x: -(rect.x + rect.width), y: rect.y, width: rect.width, height: rect.height } : rect;
}

/**
 * Container position that keeps `localCenter` under `screenCenter` at the given
 * rotation, for the transform `global = position + R(rotation) · (scale · local)`.
 */
export function pivotPosition(screenCenter: Point, scale: number, localCenter: Point, rotation: number): Point {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return {
    x: screenCenter.x - scale * (localCenter.x * cos - localCenter.y * sin),
    y: screenCenter.y - scale * (localCenter.x * sin + localCenter.y * cos),
  };
}

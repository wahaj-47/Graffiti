export interface TextureParams {
  grain: number;
  scatter: number;
}

function clampedNumber(value: unknown, fallback: number): number {
  // NaN and Infinity must not reach the shader's step() (undefined behavior on GPU).
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export function textureParams(config: Record<string, unknown>): TextureParams | null {
  const texture = config.brushTexture;
  if (texture === "chalk") {
    return { grain: clampedNumber(config.grain, 0.75), scatter: clampedNumber(config.scatter, 0) };
  }
  if (texture === "spray") {
    return { grain: clampedNumber(config.grain, 0), scatter: clampedNumber(config.scatter, 0.65) };
  }
  return null;
}

export function strokeSeed(strokeId: string): number {
  // FNV-1a 32-bit: offset basis 2166136261, prime 16777619.
  let hash = 2166136261;
  for (let i = 0; i < strokeId.length; i++) {
    hash = Math.imul(hash ^ strokeId.charCodeAt(i), 16777619) >>> 0;
  }
  return hash / 2 ** 32;
}

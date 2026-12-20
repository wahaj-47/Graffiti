import { describe, expect, it } from "vitest";
import { BUILTIN_BRUSHES } from "./presets";
import { PaintBrush } from "~/components/tool/PaintBrush";

const DEFAULT_KEYS = Object.keys(PaintBrush.defaultConfig);
const ALLOWED_KEYS = ["id", "name", "opacity", "radius", "smoothing", "brushTexture"];
const TEXTURES = ["round", "chalk", "spray"] as const;

describe("built-in brush presets", () => {
  it("has six named brushes", () => {
    expect(BUILTIN_BRUSHES).toHaveLength(6);
    for (const brush of BUILTIN_BRUSHES) {
      expect(brush.id).toMatch(/^[a-z-]+$/);
      expect(brush.name.length).toBeGreaterThan(0);
    }
  });

  it("has unique ids and names", () => {
    expect(new Set(BUILTIN_BRUSHES.map((b) => b.id)).size).toBe(6);
    expect(new Set(BUILTIN_BRUSHES.map((b) => b.name)).size).toBe(6);
  });

  it("only uses knobs the PaintBrush tool actually has", () => {
    expect(DEFAULT_KEYS).toContain("brushTexture");
    for (const brush of BUILTIN_BRUSHES) {
      for (const key of ["radius", "opacity", "smoothing"]) {
        expect(DEFAULT_KEYS).toContain(key);
        expect(brush).toHaveProperty(key);
      }
      // No extra knobs beyond id/name/params/texture (brushes are color-agnostic).
      for (const key of Object.keys(brush)) {
        expect(ALLOWED_KEYS).toContain(key);
      }
      expect(brush.brushTexture).toBeDefined();
      expect(TEXTURES).toContain(brush.brushTexture);
    }
    expect(BUILTIN_BRUSHES.find((b) => b.id === "chalk")?.brushTexture).toBe("chalk");
    expect(BUILTIN_BRUSHES.find((b) => b.id === "spray")?.brushTexture).toBe("spray");
  });

  it("keeps every value inside the engine's property ranges", () => {
    for (const brush of BUILTIN_BRUSHES) {
      expect(brush.radius).toBeGreaterThan(0);
      expect(brush.opacity).toBeGreaterThan(0);
      expect(brush.opacity).toBeLessThanOrEqual(1);
      expect(brush.smoothing).toBeGreaterThanOrEqual(0);
      expect(brush.smoothing).toBeLessThanOrEqual(0.9);
    }
  });
});

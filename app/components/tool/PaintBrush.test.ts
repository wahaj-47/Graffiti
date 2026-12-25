import { describe, expect, it } from "vitest";
import { PaintBrush as PaintBrushDef } from "./PaintBrush";
import { Eraser } from "./Eraser";

describe("shader hook dispatch", () => {
  it("only the paint brush exposes a shader hook", () => {
    expect(typeof PaintBrushDef.shader).toBe("function");
    expect((Eraser as { shader?: unknown }).shader).toBeUndefined();
  });

  it("returns null for round/missing texture (legacy strokes stay smooth)", () => {
    expect(PaintBrushDef.shader!({}, "stroke-1")).toBeNull();
    expect(PaintBrushDef.shader!({ brushTexture: "round" }, "stroke-1")).toBeNull();
  });

  it("accepts stroke instructions (chalk drag direction) without breaking null returns", () => {
    expect(PaintBrushDef.shader!({ brushTexture: "spray" }, "stroke-1", [])).toBeNull();
  });
});

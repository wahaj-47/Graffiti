import { describe, expect, it } from "vitest";
import { strokeSeed, textureParams } from "./texture";

describe("textureParams", () => {
  it("returns null when no texture is set", () => {
    expect(textureParams({})).toBeNull();
    expect(textureParams({ brushTexture: "round" })).toBeNull();
    expect(textureParams({ brushTexture: "airbrush" })).toBeNull(); // unknown kind
  });

  it("resolves chalk and spray defaults", () => {
    expect(textureParams({ brushTexture: "chalk" })).toEqual({ grain: 0.75, scatter: 0 });
    expect(textureParams({ brushTexture: "spray" })).toEqual({ grain: 0, scatter: 0.65 });
  });

  it("honours explicit grain/scatter and clamps to [0, 1]", () => {
    expect(textureParams({ brushTexture: "chalk", grain: 0.5, scatter: 2 })).toEqual({ grain: 0.5, scatter: 1 });
    expect(textureParams({ brushTexture: "spray", grain: -1 })).toEqual({ grain: 0, scatter: 0.65 });
  });

  it("rejects NaN/Infinity instead of passing them to the shader", () => {
    expect(textureParams({ brushTexture: "chalk", grain: NaN, scatter: Infinity })).toEqual({
      grain: 0.75,
      scatter: 0,
    });
  });
});

describe("strokeSeed", () => {
  it("is deterministic and in [0, 1)", () => {
    expect(strokeSeed("abc")).toBe(strokeSeed("abc"));
    expect(strokeSeed("abc")).not.toBe(strokeSeed("abd"));
    for (const id of ["", "a", "1234", "client-9-xkcd"]) {
      const s = strokeSeed(id);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThan(1);
    }
  });
});

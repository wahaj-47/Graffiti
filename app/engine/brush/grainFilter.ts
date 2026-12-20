import { Texture, UniformGroup, Filter, GlProgram, defaultFilterVert } from "pixi.js";
import { strokeSeed, type TextureParams } from "~/engine/brushes/texture";

// Pixi 8 filters are ES300-style (in/out/finalColor); GlProgram injects precision + version defines.
const GRAIN_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture; // filter input (the stroke ribbon); auto-bound by Filter itself
uniform sampler2D uTip;     // custom brush-tip seam; white 1x1 until texture upload lands
uniform float uSeed;
uniform float uGrain;
uniform float uScatter;

float hash(vec2 cell) {
  vec2 p = fract(cell * vec2(123.34, 456.21) + uSeed);
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec4 c = texture(uTexture, vTextureCoord);
  vec4 tip = texture(uTip, vTextureCoord);
  float n = hash(floor(vTextureCoord * 64.0));
  // chalk: speckle dropout + alpha grain; spray: scatter dropout (width-independent, per spec)
  float speckle = mix(1.0, step(1.0 - uGrain, n), step(0.001, uGrain));
  float scatter = mix(1.0, step(1.0 - uScatter, n), step(0.001, uScatter));
  float chalkGrain = mix(1.0, 0.55 + 0.45 * n, step(0.001, uGrain));
  // ribbon pixels are premultiplied, so scale the whole vector by coverage
  float coverage = speckle * scatter * chalkGrain * tip.a;
  finalColor = c * coverage;
}
`;

// GlProgram.from caches by source, but hoisting makes the one-time build explicit.
const GRAIN_PROGRAM = GlProgram.from({ vertex: defaultFilterVert, fragment: GRAIN_FRAGMENT, name: "grain-filter" });

/**
 * Grain/scatter filter for one textured stroke. Uniforms are fixed at creation:
 * the seed comes from the synced stroke id so every client renders identical grain.
 */
export function makeGrainFilter(params: TextureParams, strokeId: string): Filter {
  return new Filter({
    glProgram: GRAIN_PROGRAM,
    resources: {
      grainUniforms: new UniformGroup({
        uSeed: { value: strokeSeed(strokeId), type: "f32" },
        uGrain: { value: params.grain, type: "f32" },
        uScatter: { value: params.scatter, type: "f32" },
      }),
      uTip: Texture.WHITE.source,
    },
  });
}
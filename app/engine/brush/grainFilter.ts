import { Texture, UniformGroup, Filter, GlProgram, defaultFilterVert } from "pixi.js";
import { strokeSeed, type TextureParams } from "~/engine/brushes/texture";

// No "#version 300 es": GlProgram compiles this as GLSL ES 1.00, with compat #defines mapping
// in/out/finalColor/texture to their ES 1.00 names on WebGL1.
const GRAIN_FRAGMENT = `precision highp float;

in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture; // filter input (the stroke ribbon); auto-bound by Filter itself
uniform sampler2D uTip;     // custom brush-tip seam; white 1x1 until texture upload lands
uniform float uSeed;
uniform float uGrain;
uniform float uScatter;

float hash(vec2 cell) {
  // fp16 (mediump) has an ~11-bit mantissa: at ~1e4 magnitudes fract() quantizes to 0 and the
  // grain collapses to one constant per stroke, so every intermediate here stays small.
  vec2 p = fract(cell * vec2(0.1031, 0.1137) + uSeed);
  p = fract(p + dot(p, p + 45.32));
  return fract(p.x * p.y * 63.71);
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

// Lazy: GlProgram.from calls document.createElement for a WebGL test context, which is
// absent in node tests that import this module transitively (e.g. PaintBrush.test.ts).
// Built once on first use and cached, so browser behavior is unchanged.
let grainProgram: GlProgram | null = null;
function getGrainProgram(): GlProgram {
  grainProgram ??= GlProgram.from({ vertex: defaultFilterVert, fragment: GRAIN_FRAGMENT, name: "grain-filter" });
  return grainProgram;
}

/**
 * Grain/scatter filter for one textured stroke. Uniforms are fixed at creation:
 * the seed comes from the synced stroke id so every client renders identical grain.
 */
export function makeGrainFilter(params: TextureParams, strokeId: string): Filter {
  return new Filter({
    glProgram: getGrainProgram(),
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

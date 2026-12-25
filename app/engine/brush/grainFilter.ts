import { Texture, UniformGroup, Filter, GlProgram, defaultFilterVert } from "pixi.js";
import { strokeSeed, type TextureParams } from "~/engine/brushes/texture";

// No "#version 300 es": GlProgram compiles this as GLSL ES 1.00, with compat #defines mapping
// in/out/finalColor/texture to their ES 1.00 names on WebGL1.
const GRAIN_FRAGMENT = `precision highp float;

in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture; // filter input (the stroke ribbon); auto-bound by Filter itself
uniform sampler2D uTip;     // custom brush-tip seam; white 1x1 until texture upload lands
uniform vec4 uInputSize;    // global filter uniform: input texture size (bounding-box px)
uniform float uSeed;
uniform float uGrain;
uniform float uScatter;
uniform vec2 uDir; // unit drag direction from synced geometry; zero => isotropic grain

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
  // vTextureCoord is normalized over the stroke's bounding box, so a fixed cell count would
  // stretch as the stroke grows. uInputSize maps it back to bounding-box-local units, so the
  // grain keeps a constant cell size (width-independent, per spec). mod() keeps the hash input
  // fp16-safe on very large artboards.
  vec2 px = vTextureCoord * uInputSize.xy; // bounding-box-local pixels
  // Chalk drag streaks: stretch grain cells 3x along the drag so features elongate into
  // streaks parallel to it. Degenerate direction (dot, single point) stays isotropic.
  float dl = length(uDir);
  bool hasDir = dl > 0.001;
  vec2 along = hasDir ? uDir / dl : vec2(1.0, 0.0);
  vec2 lp = vec2(dot(px, along) / (hasDir ? 3.0 : 1.0), dot(px, vec2(-along.y, along.x)));
  // Two grain octaves: fine 2px speckle + coarse ~16px patches, so coverage reads as
  // powdery light/dark regions instead of uniform static.
  float nFine  = hash(mod(floor(lp / 2.0), 4096.0));
  float nPatch = hash(mod(floor(lp / 16.0), 4096.0));
  // chalk: speckle dropout + patchy alpha grain; spray: scatter dropout (filter unused for spray)
  float speckle = mix(1.0, step(1.0 - uGrain, nFine), step(0.001, uGrain));
  float scatter = mix(1.0, step(1.0 - uScatter, nPatch), step(0.001, uScatter));
  float chalkGrain = mix(1.0, (0.5 + 0.5 * nPatch) * (0.6 + 0.4 * nFine), step(0.001, uGrain));
  // Crumbly edge: erode the antialiased boundary with noise so the outline isn't a clean line.
  // Interior ribbon alpha is 1, so this only eats the ~1px edge band where c.a < 1.
  float edgeCut = step(0.6 * uGrain * nFine, c.a);
  // ribbon pixels are premultiplied, so scale the whole vector by coverage
  float coverage = speckle * scatter * chalkGrain * edgeCut * tip.a;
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
 * Grain/scatter filter for one textured stroke. The seed comes from the synced stroke id
 * and the drag direction from synced geometry, so every client renders identical grain;
 * the direction can be re-aimed in place afterwards (see setGrainDirection).
 */
export function makeGrainFilter(
  params: TextureParams,
  strokeId: string,
  dir?: readonly [number, number],
): Filter {
  return new Filter({
    glProgram: getGrainProgram(),
    resources: {
      grainUniforms: new UniformGroup({
        uSeed: { value: strokeSeed(strokeId), type: "f32" },
        uGrain: { value: params.grain, type: "f32" },
        uScatter: { value: params.scatter, type: "f32" },
        uDir: { value: new Float32Array(dir ?? [0, 0]), type: "vec2<f32>" },
      }),
      uTip: Texture.WHITE.source,
    },
  });
}

/**
 * Re-aim a grain filter's drag streaks in place — live strokes update the uniform as the
 * stroke grows. Non-UBO uniform groups re-upload every frame, so no filter rebuild needed.
 */
export function setGrainDirection(filter: Filter, dir: readonly [number, number]): void {
  // grainUniforms is makeGrainFilter's contract; absent => this filter isn't a grain filter.
  filter.resources?.grainUniforms?.uniforms?.uDir?.set(dir);
}

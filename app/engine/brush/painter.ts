import { Container, Graphics, RenderTexture, Sprite } from "pixi.js";
import type { Filter } from "pixi.js";
import type { Instruction, StrokeRecord } from "~/engine/schema";

export type PaintFn = (g: Graphics, instructions: Instruction[], config: any) => void;

/** Pixi 8.13 render signature: one options object. */
export type RenderFn = (options: any) => void;

const scratchGraphics = new Graphics();
const scratchContainer = new Container();
scratchContainer.addChild(scratchGraphics);
const compositeSprite = new Sprite();

let scratchTexture: RenderTexture | null = null;

/** One shared intermediate RT: paintStroke renders into it sequentially, so a
 *  per-layer copy would just duplicate VRAM (~8MB at the default canvas size). */
function getScratch(target: { width: number; height: number }): RenderTexture {
  if (!scratchTexture || scratchTexture.width !== target.width || scratchTexture.height !== target.height) {
    scratchTexture?.destroy(true);
    scratchTexture = RenderTexture.create({ width: target.width, height: target.height });
  }
  return scratchTexture;
}

/**
 * Commits one stroke onto a layer's RenderTexture.
 *
 * Paint strokes are drawn at full alpha into `scratch`, then composited with the
 * stroke opacity, so overlapping ribbon segments never double-blend. An optional
 * `filter` (e.g. brush grain) is applied to the ribbon for the scratch render only.
 * Erase strokes are drawn straight into the target with `blendMode: "erase"`,
 * which is a destination-out operation against the layer's own pixels — callers
 * never pass a filter for erase strokes.
 */
export function paintStroke(
  renderer: { render: RenderFn },
  target: { width: number; height: number },
  record: StrokeRecord,
  instructions: Instruction[],
  paint: PaintFn,
  filter?: Filter | null,
): void {
  const config = record.config as { erase?: boolean; opacity?: number };
  const scratch = getScratch(target);

  scratchGraphics.clear();
  scratchGraphics.filters = filter ? [filter] : null;
  paint(scratchGraphics, instructions, record.config);
  scratchGraphics.blendMode = config.erase ? "erase" : "normal";

  const opacity = config.opacity ?? 1;

  if (config.erase) {
    scratchGraphics.filters = null; // never render an erase through a caller-owned filter
    scratchContainer.alpha = opacity;
    renderer.render({ container: scratchContainer, target, clear: false });
    scratchContainer.alpha = 1;
    return;
  }

  scratchContainer.alpha = 1;
  renderer.render({ container: scratchContainer, target: scratch, clear: true });
  // Detach before compositing so the shared scratch never keeps a caller-owned filter alive.
  scratchGraphics.filters = null;

  compositeSprite.texture = scratch as never;
  compositeSprite.alpha = opacity;
  renderer.render({ container: compositeSprite, target, clear: false });
  compositeSprite.alpha = 1;
}

/** Clears a layer texture (used when a stroke is removed and the layer must be rebuilt). */
export function clearTexture(renderer: { render: RenderFn }, target: { width: number; height: number }): void {
  renderer.render({ container: scratchContainer, target, clear: true });
}

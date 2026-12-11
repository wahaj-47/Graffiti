import { Container, Graphics, Sprite } from "pixi.js";
import type { Instruction, StrokeRecord } from "~/engine/schema";

export type PaintFn = (g: Graphics, instructions: Instruction[], config: any) => void;

/** Pixi 8.13 render signature: one options object. */
export type RenderFn = (options: any) => void;

const scratchGraphics = new Graphics();
const scratchContainer = new Container();
scratchContainer.addChild(scratchGraphics);
const compositeSprite = new Sprite();

/**
 * Commits one stroke onto a layer's RenderTexture.
 *
 * Paint strokes are drawn at full alpha into `scratch`, then composited with the
 * stroke opacity, so overlapping ribbon segments never double-blend.
 * Erase strokes are drawn straight into the target with `blendMode: "erase"`,
 * which is a destination-out operation against the layer's own pixels.
 */
export function paintStroke(
  renderer: { render: RenderFn },
  target: { width: number; height: number },
  scratch: { width: number; height: number },
  record: StrokeRecord,
  instructions: Instruction[],
  paint: PaintFn,
): void {
  const config = record.config as { erase?: boolean; opacity?: number };

  scratchGraphics.clear();
  paint(scratchGraphics, instructions, record.config);
  scratchGraphics.blendMode = config.erase ? "erase" : "normal";

  const opacity = config.opacity ?? 1;

  if (config.erase) {
    scratchContainer.alpha = opacity;
    renderer.render({ container: scratchContainer, target, clear: false });
    scratchContainer.alpha = 1;
    return;
  }

  scratchContainer.alpha = 1;
  renderer.render({ container: scratchContainer, target: scratch, clear: true });

  compositeSprite.texture = scratch as never;
  compositeSprite.alpha = opacity;
  renderer.render({ container: compositeSprite, target, clear: false });
  compositeSprite.alpha = 1;
}

/** Clears a layer texture (used when a stroke is removed and the layer must be rebuilt). */
export function clearTexture(
  renderer: { render: RenderFn },
  target: { width: number; height: number },
): void {
  renderer.render({ container: scratchContainer, target, clear: true });
}

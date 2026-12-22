import type { Graphics } from "pixi.js";
import { Brush, type BrushConfig } from "./Brush";
import { paintPoints, paintSpray, points } from "~/engine/brush/geometry";
import { sprayDots } from "~/engine/brushes/spray";
import { strokeSeed } from "~/engine/brushes/texture";
import type { Instruction } from "~/engine/schema";

export interface PaintBrushConfig extends BrushConfig {
  readonly id: "paint-brush";
  // Texture knobs are plain config (no @GProperty): not user-facing sliders in this cut.
  brushTexture?: "round" | "chalk" | "spray" | "stamp";
  grain?: number;
  scatter?: number;
  /** Key into the synced Yjs `stamps` map (imported brush-tip image; only for `brushTexture: "stamp"`). */
  stampId?: string;
}

export function paint(
  g: Graphics,
  instructions: Instruction[],
  config: PaintBrushConfig,
  strokeId?: string,
): void {
  // Stamp strokes are drawn as image sprites by the renderers (painter.ts / LiveStroke),
  // which the Graphics API cannot express — so the vector path here is a no-op for them.
  if (config.brushTexture === "stamp") return;
  const pts = points(instructions);
  if (config.brushTexture === "spray") {
    // Seeded dot cloud; the stroke id keeps the grain identical across collaborators.
    paintSpray(g, sprayDots(pts, config.radius, strokeSeed(strokeId ?? "")), config.color);
    return;
  }
  paintPoints(g, pts, config.radius, config.color);
}

export class PaintBrush extends Brush<PaintBrushConfig> {
  id: PaintBrushConfig["id"] = "paint-brush";
}

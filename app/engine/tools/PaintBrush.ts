import type { Graphics } from "pixi.js";
import { Brush, type BrushConfig } from "./Brush";
import { paintPoints, points } from "~/engine/brush/geometry";
import type { Instruction } from "~/engine/schema";

export interface PaintBrushConfig extends BrushConfig {
  readonly id: "paint-brush";
  // Texture knobs are plain config (no @GProperty): not user-facing sliders in this cut.
  brushTexture?: "round" | "chalk" | "spray";
  grain?: number;
  scatter?: number;
}

export function paint(g: Graphics, instructions: Instruction[], config: PaintBrushConfig): void {
  paintPoints(g, points(instructions), config.radius, config.color);
}

export class PaintBrush extends Brush<PaintBrushConfig> {
  id: PaintBrushConfig["id"] = "paint-brush";
}

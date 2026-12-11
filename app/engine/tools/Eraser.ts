import type { Graphics } from "pixi.js";
import { RadiusTool } from "./Brush";
import type { StrokeToolConfig } from "./StrokeTool";
import { paintPoints, points } from "~/engine/brush/geometry";
import type { Instruction } from "~/engine/schema";

export interface EraserConfig extends StrokeToolConfig {
  readonly id: "eraser-tool";
  erase: true;
}

/** Raster erase: the painter renders this geometry with `blendMode: "erase"` into the layer texture. */
export function paint(g: Graphics, instructions: Instruction[], config: EraserConfig): void {
  paintPoints(g, points(instructions), config.radius, "#ffffff");
}

export class Eraser extends RadiusTool<EraserConfig> {
  id: EraserConfig["id"] = "eraser-tool";
}

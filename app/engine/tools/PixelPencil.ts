import type { Graphics } from "pixi.js";
import { StrokeTool, type StrokeToolConfig } from "./StrokeTool";
import { paintPixels, points } from "~/engine/brush/geometry";
import { GProperty } from "../decorators/GProperty";
import type { Instruction } from "~/engine/schema";

export interface PixelPencilConfig extends StrokeToolConfig {
  readonly id: "pixel-pencil";
  color: string;
  readonly pixel: true;
}

export function paint(g: Graphics, instructions: Instruction[], config: PixelPencilConfig): void {
  paintPixels(g, points(instructions), config.radius, String(config.color));
}

/**
 * Grid-snapped square brush. Extends StrokeTool directly (not Brush) because
 * GProperty metadata is own-keyed per class, so a subclass can't drop Brush's
 * Smoothing property from the panel; smoothing stays pinned at 0 in the config.
 */
export class PixelPencil extends StrokeTool<PixelPencilConfig> {
  id: PixelPencilConfig["id"] = "pixel-pencil";

  @GProperty({ type: "color", label: "Color" })
  get color(): string {
    return this.config.color;
  }

  set color(value: string) {
    this.config.color = value;
    this.broadcast();
  }

  @GProperty({ type: "number", label: "Radius", step: 1 })
  get radius(): number {
    return this.config.radius;
  }

  set radius(value: number) {
    // Floor, not round: the pinned test requires 4.7 -> 4.
    this.config.radius = Math.floor(value);
    this.broadcast();
  }

  @GProperty({ type: "range", label: "Opacity", min: 0, max: 1, step: 0.05 })
  get opacity(): number {
    return this.config.opacity;
  }

  set opacity(value: number) {
    this.config.opacity = value;
    this.broadcast();
  }
}
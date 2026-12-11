import type { Graphics, Point } from "pixi.js";
import { ShapeTool, type ShapeConfig } from "./ShapeTool";
import type { Instruction } from "~/engine/schema";

export interface EllipseConfig extends ShapeConfig {
  readonly id: "ellipse-tool";
}

export function paint(g: Graphics, instructions: Instruction[], config: EllipseConfig): void {
  for (const i of instructions) {
    if (i.a !== "ellipse") continue;
    g.ellipse(i.x + i.w / 2, i.y + i.h / 2, i.w / 2, i.h / 2);
    g.stroke({ width: config.radius, color: String(config.color), alpha: config.opacity });
  }
}

export class Ellipse extends ShapeTool<EllipseConfig> {
  id: EllipseConfig["id"] = "ellipse-tool";

  shape(start: Point, end: Point, shift: boolean): Instruction {
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    const size = Math.max(w, h);
    return {
      a: "ellipse",
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: shift ? size : w,
      h: shift ? size : h,
    };
  }
}

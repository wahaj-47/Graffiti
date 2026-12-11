import type { Graphics, Point } from "pixi.js";
import { ShapeTool, type ShapeConfig } from "./ShapeTool";
import type { Instruction } from "~/engine/schema";

export interface RectConfig extends ShapeConfig {
  readonly id: "rect-tool";
}

export function paint(g: Graphics, instructions: Instruction[], config: RectConfig): void {
  for (const i of instructions) {
    if (i.a !== "rect") continue;
    g.rect(i.x, i.y, i.w, i.h);
    g.stroke({ width: config.radius, color: String(config.color), alpha: config.opacity, join: "round" });
  }
}

export class Rect extends ShapeTool<RectConfig> {
  id: RectConfig["id"] = "rect-tool";

  shape(start: Point, end: Point, shift: boolean): Instruction {
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    const size = shift ? Math.max(w, h) : 0;
    return {
      a: "rect",
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: shift ? size : w,
      h: shift ? size : h,
    };
  }
}

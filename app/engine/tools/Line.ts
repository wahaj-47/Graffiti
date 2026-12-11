import type { Graphics, Point } from "pixi.js";
import { ShapeTool, type ShapeConfig } from "./ShapeTool";
import type { Instruction } from "~/engine/schema";

export interface LineConfig extends ShapeConfig {
  readonly id: "line-tool";
}

export function paint(g: Graphics, instructions: Instruction[], config: LineConfig): void {
  for (const i of instructions) {
    if (i.a !== "line") continue;
    g.moveTo(i.x1, i.y1);
    g.lineTo(i.x2, i.y2);
    g.stroke({ width: config.radius, color: String(config.color), alpha: config.opacity, cap: "round", join: "round" });
  }
}

export class Line extends ShapeTool<LineConfig> {
  id: LineConfig["id"] = "line-tool";

  shape(start: Point, end: Point, shift: boolean): Instruction {
    let x2 = end.x;
    let y2 = end.y;
    if (shift) {
      const dx = x2 - start.x;
      const dy = y2 - start.y;
      const len = Math.hypot(dx, dy);
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      x2 = start.x + len * Math.cos(angle);
      y2 = start.y + len * Math.sin(angle);
    }
    return { a: "line", x1: start.x, y1: start.y, x2, y2 };
  }
}

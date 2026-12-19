import type { FederatedPointerEvent } from "pixi.js";
import { Tool } from "./Tool";
import type { ToolConfig } from "~/types";
import { angleDelta } from "~/engine/core/transforms";

export interface RotateToolConfig extends ToolConfig {
  readonly id: "rotate-tool";
}

/** Rotates the viewport by dragging around its center; view state only, never undoable. */
export class RotateTool extends Tool<RotateToolConfig> {
  id: RotateToolConfig["id"] = "rotate-tool";

  /** True once the drag exceeded the tap threshold; the canvas resets it on `R` keydown. */
  static dragged = false;

  private startAngle = 0;
  private startRotation = 0;

  onPointerDown(e: FederatedPointerEvent): void {
    super.onPointerDown(e);
    const view = this.ctx.view;
    if (!view) return;
    const c = view.getCenter();
    this.startAngle = Math.atan2(e.global.y - c.y, e.global.x - c.x);
    this.startRotation = view.getRotation();
  }

  onPointerMove(e: FederatedPointerEvent): void {
    if (!Tool.isPointerDown) return;
    const view = this.ctx.view;
    if (!view) return;
    const c = view.getCenter();
    const delta = angleDelta(this.startAngle, Math.atan2(e.global.y - c.y, e.global.x - c.x));
    view.setRotation(this.startRotation + delta);
    if (Math.abs(delta) > 0.05) RotateTool.dragged = true;
  }
}

export function paint(): void {
  // RotateTool produces no geometry.
}

import type { FederatedPointerEvent, Point } from "pixi.js";
import { Tool } from "./Tool";
import { GProperty } from "../decorators/GProperty";
import type { ToolConfig } from "~/types";
import type { Instruction } from "~/engine/schema";

export interface ShapeConfig extends ToolConfig {
  radius: number;
  opacity: number;
  color: string;
}

/**
 * Drag-to-draw shapes: one geometry instruction, replaced in place while the
 * pointer moves, committed on release.
 */
export abstract class ShapeTool<T extends ShapeConfig> extends Tool<T> {
  /** `shift` = true when the Shift key is held (constrain to square / 45° angles). */
  abstract shape(start: Point, end: Point, shift: boolean): Instruction;

  private start: Point | null = null;

  @GProperty({ type: "color", label: "Color" })
  get color(): T["color"] {
    return this.config.color;
  }

  set color(value: T["color"]) {
    this.config.color = value;
    this.broadcast();
  }

  @GProperty({ type: "number", label: "Stroke Width" })
  get radius(): T["radius"] {
    return this.config.radius;
  }

  set radius(value: T["radius"]) {
    this.config.radius = value;
    this.broadcast();
  }

  @GProperty({ type: "range", label: "Opacity", min: 0, max: 1, step: 0.05 })
  get opacity(): T["opacity"] {
    return this.config.opacity;
  }

  set opacity(value: T["opacity"]) {
    this.config.opacity = value;
    this.broadcast();
  }

  onPointerDown(e: FederatedPointerEvent): void {
    super.onPointerDown(e);
    this.start = this.getLocalPosition(e);
    this.beginTransaction();
    this.transact([this.shape(this.start, this.start, e.shiftKey)]);
  }

  onPointerMove(e: FederatedPointerEvent): void {
    if (!Tool.isPointerDown || !Tool.isPointerOver || !this.start) return;
    this.replaceTransaction(this.shape(this.start, this.getLocalPosition(e), e.shiftKey));
  }

  onPointerUp(e: FederatedPointerEvent): void {
    super.onPointerUp(e);
    this.endTransaction();
    this.start = null;
  }

  onPointerUpOutside(e: FederatedPointerEvent): void {
    super.onPointerUpOutside(e);
    this.endTransaction();
    this.start = null;
  }

  onPointerLeave(e: FederatedPointerEvent): void {
    super.onPointerLeave(e);
    if (Tool.isPointerDown) {
      this.endTransaction();
      this.start = null;
    }
  }

  onPointerTap(e: FederatedPointerEvent): void {
    super.onPointerTap(e);
    const p = this.getLocalPosition(e);
    this.beginTransaction();
    this.transact([this.shape(p, p, e.shiftKey)]);
    this.endTransaction();
  }
}

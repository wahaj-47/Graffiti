import { StrokeTool, type StrokeToolConfig } from "./StrokeTool";
import { GProperty } from "../decorators/GProperty";
import { recordColor } from "../brushes/colorHistory";

export interface BrushConfig extends StrokeToolConfig {
  color: string;
}

/** Radius-only pen-like tool base: radius / opacity / smoothing become auto-UI properties. */
export abstract class RadiusTool<T extends StrokeToolConfig> extends StrokeTool<T> {
  @GProperty({ type: "number", label: "Radius" })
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

  @GProperty({ type: "range", label: "Smoothing", min: 0, max: 0.9, step: 0.05 })
  get smoothing(): T["smoothing"] {
    return this.config.smoothing;
  }

  set smoothing(value: T["smoothing"]) {
    this.config.smoothing = value;
    this.broadcast();
  }
}

/** Pen-like tool with a color: adds Color on top of RadiusTool's auto-UI properties. */
export abstract class Brush<T extends BrushConfig> extends RadiusTool<T> {
  @GProperty({ type: "color", label: "Color" })
  get color(): T["color"] {
    return this.config.color;
  }

  set color(value: T["color"]) {
    this.config.color = value;
    this.broadcast();
  }

  // Remember the color of every committed stroke (not of picker changes) so the
  // DetailsPanel swatch row only fills with colors the user actually painted with.
  protected endTransaction(): void {
    super.endTransaction();
    recordColor(this.config.color);
  }
}
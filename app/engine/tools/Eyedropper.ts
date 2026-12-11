import type { FederatedPointerEvent } from "pixi.js";
import { Tool } from "./Tool";
import type { ToolConfig } from "~/types";
import type { Graphics } from "pixi.js";
import type { Instruction } from "~/engine/schema";

export interface EyedropperConfig extends ToolConfig {
  readonly id: "eyedropper-tool";
}

/** Samples the topmost visible pixel under the pointer and pushes it to the shared brush color. */
export class Eyedropper extends Tool<EyedropperConfig> {
  id: EyedropperConfig["id"] = "eyedropper-tool";

  onPointerDown(e: FederatedPointerEvent): void {
    super.onPointerDown(e);
    const { x, y } = this.getLocalPosition(e);
    const color = this.ctx.sampleColor(x, y);
    if (color) this.ctx.setColor(color);
  }
}

export function paint(): void {
  // Eyedropper produces no geometry.
}

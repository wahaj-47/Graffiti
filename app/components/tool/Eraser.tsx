import { EraserIcon } from "lucide-react";
import { Eraser as Engine, paint } from "~/engine/tools/Eraser";
import type { EraserConfig } from "~/engine/tools/Eraser";
import type { ToolDefinition } from "~/types";

export const Eraser: ToolDefinition<EraserConfig> = {
  id: "eraser-tool",
  name: "Eraser",
  defaultConfig: { radius: 20, opacity: 1, smoothing: 0.3, erase: true },
  shortcut: "e",
  Icon: EraserIcon,
  Engine,
  paint,
  cursor: "ring",
};

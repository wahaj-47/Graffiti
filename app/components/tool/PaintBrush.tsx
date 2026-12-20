import { PaintbrushIcon } from "lucide-react";
import { PaintBrush as Engine, paint } from "~/engine/tools/PaintBrush";
import type { PaintBrushConfig } from "~/engine/tools/PaintBrush";
import type { ToolDefinition } from "~/types";

export const PaintBrush: ToolDefinition<PaintBrushConfig> & { defaultColor: string } = {
  id: "paint-brush",
  name: "Paint Brush",
  defaultConfig: { color: "#ffffff", radius: 10, opacity: 1, smoothing: 0.3, brushTexture: "round" },
  defaultColor: "#ffffff",
  shortcut: "b",
  Icon: PaintbrushIcon,
  Engine,
  paint,
  cursor: "ring",
};

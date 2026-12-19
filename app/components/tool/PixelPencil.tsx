import { Grid3x3Icon } from "lucide-react";
import { PixelPencil as Engine, paint } from "~/engine/tools/PixelPencil";
import type { PixelPencilConfig } from "~/engine/tools/PixelPencil";
import type { ToolDefinition } from "~/types";

export const PixelPencil: ToolDefinition<PixelPencilConfig> = {
  id: "pixel-pencil",
  name: "Pixel Pencil",
  defaultConfig: { color: "#ffffff", radius: 4, opacity: 1, smoothing: 0, pixel: true },
  shortcut: "n",
  Icon: Grid3x3Icon,
  Engine,
  paint,
  cursor: "crosshair",
};

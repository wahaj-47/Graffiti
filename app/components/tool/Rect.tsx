import { SquareIcon } from "lucide-react";
import { Rect as Engine, paint } from "~/engine/tools/Rect";
import type { RectConfig } from "~/engine/tools/Rect";
import type { ToolDefinition } from "~/types";

export const Rect: ToolDefinition<RectConfig> = {
  id: "rect-tool",
  name: "Rectangle",
  defaultConfig: { color: "#ffffff", radius: 4, opacity: 1 },
  shortcut: "r",
  Icon: SquareIcon,
  Engine,
  paint,
  cursor: "crosshair",
};

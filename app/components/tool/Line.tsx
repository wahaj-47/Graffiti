import { MinusIcon } from "lucide-react";
import { Line as Engine, paint } from "~/engine/tools/Line";
import type { LineConfig } from "~/engine/tools/Line";
import type { ToolDefinition } from "~/types";

export const Line: ToolDefinition<LineConfig> = {
  id: "line-tool",
  name: "Line",
  defaultConfig: { color: "#000000", radius: 4, opacity: 1 },
  shortcut: "l",
  Icon: MinusIcon,
  Engine,
  paint,
  cursor: "crosshair",
};

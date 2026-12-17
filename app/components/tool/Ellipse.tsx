import { CircleIcon } from "lucide-react";
import { Ellipse as Engine, paint } from "~/engine/tools/Ellipse";
import type { EllipseConfig } from "~/engine/tools/Ellipse";
import type { ToolDefinition } from "~/types";

export const Ellipse: ToolDefinition<EllipseConfig> = {
  id: "ellipse-tool",
  name: "Ellipse",
  defaultConfig: { color: "#ffffff", radius: 4, opacity: 1 },
  shortcut: "o",
  Icon: CircleIcon,
  Engine,
  paint,
  cursor: "crosshair",
};

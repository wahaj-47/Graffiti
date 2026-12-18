import { PaintBucketIcon } from "lucide-react";
import { Fill as Engine, paintFill } from "~/engine/tools/Fill";
import type { FillConfig } from "~/engine/tools/Fill";
import type { ToolDefinition } from "~/types";

export const Fill: ToolDefinition<FillConfig> = {
  id: "fill-tool",
  name: "Fill",
  defaultConfig: { color: "#000000" },
  shortcut: "f",
  Icon: PaintBucketIcon,
  Engine,
  paint: paintFill,
  cursor: "crosshair",
};
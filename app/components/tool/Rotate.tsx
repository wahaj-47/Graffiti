import { RotateCwIcon } from "lucide-react";
import { RotateTool as Engine, paint } from "~/engine/tools/RotateTool";
import type { RotateToolConfig } from "~/engine/tools/RotateTool";
import type { ToolDefinition } from "~/types";

export const Rotate: ToolDefinition<RotateToolConfig> = {
  id: "rotate-tool",
  name: "Rotate",
  defaultConfig: {},
  shortcut: "r",
  Icon: RotateCwIcon,
  Engine,
  paint,
  cursor: "grab",
};

import { PipetteIcon } from "lucide-react";
import { Eyedropper as Engine, paint } from "~/engine/tools/Eyedropper";
import type { EyedropperConfig } from "~/engine/tools/Eyedropper";
import type { ToolDefinition } from "~/types";

export const Eyedropper: ToolDefinition<EyedropperConfig> = {
  id: "eyedropper-tool",
  name: "Eyedropper",
  defaultConfig: {},
  shortcut: "i",
  Icon: PipetteIcon,
  Engine,
  paint,
  cursor: "crosshair",
};

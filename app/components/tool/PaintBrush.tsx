import { PaintbrushIcon } from "lucide-react";
import { PaintBrush as Engine, paint } from "~/engine/tools/PaintBrush";
import type { PaintBrushConfig } from "~/engine/tools/PaintBrush";
import { textureParams } from "~/engine/brushes/texture";
import { makeGrainFilter } from "~/engine/brush/grainFilter";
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
  shader: (config, strokeId) => {
    // Spray draws a seeded dot cloud; the dots are the grain, so skip the scatter filter.
    if (config.brushTexture === "spray") return null;
    const params = textureParams(config);
    return params ? makeGrainFilter(params, strokeId) : null;
  },
};

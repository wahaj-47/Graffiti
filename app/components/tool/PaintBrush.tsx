import { PaintbrushIcon } from "lucide-react";
import { PaintBrush as Engine, paint } from "~/engine/tools/PaintBrush";
import type { PaintBrushConfig } from "~/engine/tools/PaintBrush";
import { textureParams } from "~/engine/brushes/texture";
import { makeGrainFilter } from "~/engine/brush/grainFilter";
import { points, strokeDirection } from "~/engine/brush/geometry";
import type { ToolDefinition } from "~/types";

export const PaintBrush: ToolDefinition<PaintBrushConfig> & { defaultColor: string } = {
  id: "paint-brush",
  name: "Paint Brush",
  defaultConfig: { color: "#000000", radius: 10, opacity: 1, smoothing: 0.3, brushTexture: "round" },
  defaultColor: "#000000",
  shortcut: "b",
  Icon: PaintbrushIcon,
  Engine,
  paint,
  cursor: "ring",
  shader: (config, strokeId, instructions) => {
    // Spray draws a seeded dot cloud; the dots are the grain, so skip the scatter filter.
    if (config.brushTexture === "spray") return null;
    const params = textureParams(config);
    if (!params) return null;
    // Chalk streaks run along the drag; direction derives from synced geometry, so every
    // client streaks alike. Degenerate strokes fall back to isotropic grain.
    return makeGrainFilter(params, strokeId, strokeDirection(points(instructions ?? [])));
  },
};

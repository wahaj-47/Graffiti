import { Eraser } from "./Eraser";
import { PaintBrush } from "./PaintBrush";
import { Line } from "./Line";
import { Rect } from "./Rect";
import { Ellipse } from "./Ellipse";
import { Eyedropper } from "./Eyedropper";

export { PaintBrush, Eraser, Line, Rect, Ellipse, Eyedropper };

/** Stroke id -> tool definition, used by renderers to raster geometry. */
export const registry = {
  "paint-brush": PaintBrush,
  "eraser-tool": Eraser,
  "line-tool": Line,
  "rect-tool": Rect,
  "ellipse-tool": Ellipse,
  "eyedropper-tool": Eyedropper,
};

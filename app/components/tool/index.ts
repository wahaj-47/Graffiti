import { Eraser } from "./Eraser";
import { PaintBrush } from "./PaintBrush";
import { PixelPencil } from "./PixelPencil";
import { Line } from "./Line";
import { Rect } from "./Rect";
import { Ellipse } from "./Ellipse";
import { Eyedropper } from "./Eyedropper";
import { Fill } from "./Fill";
import { Rotate } from "./Rotate";

export { PaintBrush, PixelPencil, Eraser, Line, Rect, Ellipse, Eyedropper, Fill, Rotate };

/** Stroke id -> tool definition, used by renderers to raster geometry. */
export const registry = {
  "paint-brush": PaintBrush,
  "pixel-pencil": PixelPencil,
  "eraser-tool": Eraser,
  "line-tool": Line,
  "rect-tool": Rect,
  "ellipse-tool": Ellipse,
  "eyedropper-tool": Eyedropper,
  "fill-tool": Fill,
  "rotate-tool": Rotate,
};

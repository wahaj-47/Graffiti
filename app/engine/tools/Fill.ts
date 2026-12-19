import type { FederatedPointerEvent, Graphics } from "pixi.js";
import { Tool } from "./Tool";
import { GProperty } from "../decorators/GProperty";
import type { ToolConfig } from "~/types";
import { DEFAULT_HEIGHT, DEFAULT_WIDTH, strokeKey, type Instruction, type StrokeRecord } from "~/engine/schema";
import { computeFillSpans, floodFill, type RasterStroke } from "~/engine/brush/floodfill";

export interface FillConfig extends ToolConfig {
  color: string;
}

/**
 * Paint bucket: on release, flood-fills the enclosed region containing the click on the
 * active layer. The computed spans are stored in Yjs as one `fill` instruction; every
 * client renders the stored spans (no recomputation, no cross-client divergence).
 */
export class Fill extends Tool<FillConfig> {
  readonly id = "fill-tool";

  /** Artboard-local position of the pointerdown, so onPointerUp can tell a click from a drag. */
  private downPos: { x: number; y: number } | null = null;

  @GProperty({ type: "color", label: "Color" })
  get color(): string {
    return this.config.color;
  }

  set color(value: string) {
    this.config.color = value;
    this.broadcast();
  }

  onPointerDown(e: FederatedPointerEvent): void {
    super.onPointerDown(e);
    this.downPos = this.getLocalPosition(e);
  }

  onPointerUp(e: FederatedPointerEvent): void {
    // pixi delivers pointerup to the artboard's hitArea regardless of where mousedown
    // started (e.g. dragging out of the DetailsPanel), and viewport drag-to-pan always
    // ends with pointerup over the canvas — so only fill when this pointerdown began on
    // the artboard and the pointer barely moved. Read the static before super clears it.
    const wasDown = Tool.isPointerDown;
    const downPos = this.downPos;
    const up = this.getLocalPosition(e);
    super.onPointerUp(e);
    this.downPos = null;
    if (!wasDown || !downPos) return;
    if (Math.hypot(up.x - downPos.x, up.y - downPos.y) > 4) return; // dragged, not clicked

    const { x, y } = up;
    const meta = this.doc.getMap<unknown>("meta");
    const width = typeof meta.get("width") === "number" ? (meta.get("width") as number) : DEFAULT_WIDTH;
    const height = typeof meta.get("height") === "number" ? (meta.get("height") as number) : DEFAULT_HEIGHT;

    // The barrier is the active layer's rendered pixels — intended: fill considers only
    // the layer being filled. Antialiasing and stroke opacity are included, and reading
    // costs a fixed readback instead of re-stamping every stroke's geometry. Geometry
    // is the headless fallback.
    const mask = this.ctx.readInkMask?.(width, height) ?? null;
    const spans = mask
      ? floodFill(mask, width, height, x, y)
      : computeFillSpans(this.layerStrokes(), width, height, x, y);
    if (spans.length === 0) return; // seed on ink or out of bounds: no-op

    this.beginTransaction();
    this.transact([{ a: "fill", spans }]);
    this.endTransaction();
  }

  /** The active layer's committed strokes, as raster inputs. Only reached on the
   *  headless fallback path, where no renderer exists to read pixels from. */
  private layerStrokes(): RasterStroke[] {
    const strokes = this.doc.getMap<StrokeRecord>("strokes");
    const layerId = this.ctx.getLayerId();
    return Array.from(strokes.values())
      .filter((record) => record && record.layerId === layerId && record.done)
      .sort((a, b) => a.order - b.order)
      .map((record) => ({
        config: record.config as { id?: string; radius?: number; erase?: boolean },
        instructions: this.doc.getArray<Instruction>(strokeKey(record.id)).toArray(),
      }));
  }
}

/**
 * Renders stored fill spans onto a layer texture. Vertical runs of spans sharing an
 * x-range merge into single rects so adjacent rows never show 1px antialiasing seams.
 * Full alpha: `paintStroke` composites the stroke opacity itself.
 */
export function paintFill(g: Graphics, instructions: Instruction[], config: FillConfig): void {
  let drew = false;

  for (const inst of instructions) {
    if (inst.a !== "fill") continue;

    // Row-major, non-overlapping by construction; sort defensively before merging.
    const spans = [...inst.spans].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let run: { x0: number; y0: number; len: number; y1: number } | null = null;

    const flush = () => {
      if (!run) return;
      g.rect(run.x0, run.y0, run.len, run.y1 - run.y0 + 1);
      drew = true;
      run = null;
    };

    for (const [y, x0, len] of spans) {
      if (run && run.y1 + 1 === y && run.x0 === x0 && run.len === len) {
        run.y1 = y; // extend the vertical run; merged rects avoid 1px antialiasing seams
      } else {
        flush();
        run = { x0, y0: y, len, y1: y };
      }
    }
    flush();
  }

  if (drew) g.fill({ color: config.color ?? "#000000", alpha: 1 });
}

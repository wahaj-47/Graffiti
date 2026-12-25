import { Array as YArray, Doc, Map as YMap } from "yjs";

export const SCHEMA_VERSION = 2;

export const DEFAULT_WIDTH = 1920;
export const DEFAULT_HEIGHT = 1080;

export interface PieceMeta {
  title: string;
  width: number;
  height: number;
  background: string;
  schemaVersion: number;
}

/** Painterly subset of Pixi's built-in BLEND_MODES (all plain strings, no shader work);
 * extending this array is the only change needed to expose more. */
export const LAYER_BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "add",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
] as const;

export type LayerBlendMode = (typeof LAYER_BLEND_MODES)[number];

export interface LayerMeta {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  /** Optional so pre-blend docs stay valid (read falls back to "normal"). */
  blendMode?: LayerBlendMode;
}

export interface StrokeRecord {
  id: string;
  layerId: string;
  order: number;
  done: boolean;
  config: Record<string, unknown>;
}

export interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

export type Instruction =
  | { a: "p"; x: number; y: number; p: number }
  | { a: "line"; x1: number; y1: number; x2: number; y2: number }
  | { a: "rect"; x: number; y: number; w: number; h: number }
  | { a: "ellipse"; x: number; y: number; w: number; h: number }
  /** Paint bucket region: `[y, xStart, xLength]` runs of filled 1px cells,
   *  row-major, non-overlapping, clipped to the artboard. */
  | { a: "fill"; spans: number[][] };

export interface Reference {
  id: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  visible: boolean;
}

export interface Comment {
  id: string;
  x: number;
  y: number;
  name: string;
  color: string;
  text: string;
  ts: number;
}

export interface Preset {
  id: string;
  name: string;
  toolId: string;
  config: Record<string, unknown>;
}

/** Deletes the chat array left behind by the removed chat feature. Idempotent. */
export function removeChat(doc: Doc): void {
  const chat = doc.getArray<unknown>("chat");
  if (chat.length === 0) return;
  doc.transact(() => chat.delete(0, chat.length), "chat-cleanup");
}

/** Legacy v1 shapes, read-only. */
interface LegacyConfig {
  id: string;
  color?: string | number;
  radius?: number;
}
interface LegacyInstruction {
  action: string;
  data: number[];
}

export const BASE_LAYER_ID = "base";

export function layerId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function strokeKey(id: string): string {
  return `stroke:${id}`;
}

export function nextOrder(doc: Doc): number {
  const strokes = doc.getMap<StrokeRecord>("strokes");
  let max = -1;
  for (const record of strokes.values()) {
    if (record && record.order > max) max = record.order;
  }
  return max + 1;
}

/**
 * Brings a document to schema v2. Idempotent: runs once per document.
 * Legacy `history`/`instructions` arrays are folded into a single base layer.
 * Uses a non-clientID origin so the UndoManager never captures the migration.
 */
export function ensureSchema(doc: Doc): void {
  const meta = doc.getMap<unknown>("meta");
  if (meta.get("schemaVersion") === SCHEMA_VERSION) return;

  doc.transact(() => {
    migrateLegacy(doc);

    const layers = doc.getMap<LayerMeta>("layers");
    const layerOrder = doc.getArray<string>("layerOrder");
    if (!layers.size) {
      layers.set(BASE_LAYER_ID, { id: BASE_LAYER_ID, name: "Base", visible: true, opacity: 1 });
      if (!layerOrder.toArray().includes(BASE_LAYER_ID)) layerOrder.push([BASE_LAYER_ID]);
    }

    if (meta.get("title") === undefined) meta.set("title", "Untitled");
    if (meta.get("width") === undefined) meta.set("width", DEFAULT_WIDTH);
    if (meta.get("height") === undefined) meta.set("height", DEFAULT_HEIGHT);
    if (meta.get("background") === undefined) meta.set("background", "#ffffff");
    meta.set("schemaVersion", SCHEMA_VERSION);
  }, "schema");
}

function migrateLegacy(doc: Doc): void {
  const history = doc.getArray<LegacyConfig>("history");
  if (history.length === 0) return;

  const legacy = doc.getArray<YArray<LegacyInstruction>>("instructions");
  const layers = doc.getMap<LayerMeta>("layers");
  const layerOrder = doc.getArray<string>("layerOrder");
  const strokes = doc.getMap<StrokeRecord>("strokes");

  if (!layers.has(BASE_LAYER_ID)) {
    layers.set(BASE_LAYER_ID, { id: BASE_LAYER_ID, name: "Base", visible: true, opacity: 1 });
    layerOrder.push([BASE_LAYER_ID]);
  }

  history.toArray().forEach((config, i) => {
    const id = `legacy-${i}`;
    if (strokes.has(id)) return;

    const erase = config.id === "eraser-tool";
    strokes.set(id, {
      id,
      layerId: BASE_LAYER_ID,
      order: i,
      done: true,
      config: {
        id: erase ? "eraser-tool" : "paint-brush",
        color: typeof config.color === "string" ? config.color : "#ffffff",
        radius: typeof config.radius === "number" ? config.radius : 10,
        opacity: 1,
        smoothing: 0,
        erase,
      },
    });

    const target = doc.getArray<Instruction>(strokeKey(id));
    const out: Instruction[] = [];
    const src = legacy.get(i);
    // Real v1 docs store the per-stroke entry as a plain array (Yjs keeps nested plain
    // arrays as-is); YArray only appears if it was created as a nested YType. Handle both.
    const entries: LegacyInstruction[] = Array.isArray(src) ? (src as LegacyInstruction[]) : (src?.toArray() ?? []);
    for (const inst of entries) {
      const d = inst.data;
      if (inst.action === "moveTo" || inst.action === "lineTo") {
        out.push({ a: "p", x: d[0], y: d[1], p: 0.5 });
      } else if (inst.action === "circle") {
        out.push({ a: "ellipse", x: d[0] - d[2], y: d[1] - d[2], w: d[2] * 2, h: d[2] * 2 });
      }
    }
    target.push(out);
  });

  history.delete(0, history.length);
  legacy.delete(0, legacy.length);
}

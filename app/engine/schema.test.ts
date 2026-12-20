import { Doc } from "yjs";
import { describe, expect, it } from "vitest";
import {
  BASE_LAYER_ID,
  ensureSchema,
  nextOrder,
  removeChat,
  SCHEMA_VERSION,
  strokeKey,
  type LayerMeta,
  type StrokeRecord,
} from "./schema";

describe("ensureSchema", () => {
  it("initializes a fresh doc with base layer and meta defaults", () => {
    const doc = new Doc();
    ensureSchema(doc);

    const meta = doc.getMap<Record<string, unknown>>("meta");
    expect(meta.get("schemaVersion")).toBe(SCHEMA_VERSION);
    expect(meta.get("title")).toBe("Untitled");
    expect(meta.get("width")).toBe(1920);
    expect(meta.get("height")).toBe(1080);

    const layerOrder = doc.getArray<string>("layerOrder");
    expect(layerOrder.toArray()).toEqual([BASE_LAYER_ID]);
    expect(doc.getMap<LayerMeta>("layers").get(BASE_LAYER_ID)?.name).toBe("Base");
    expect(doc.getMap("strokes").size).toBe(0);
  });

  it("is idempotent", () => {
    const doc = new Doc();
    ensureSchema(doc);
    ensureSchema(doc);
    expect(doc.getArray("layerOrder").toArray()).toEqual([BASE_LAYER_ID]);
    expect(doc.getMap("layers").size).toBe(1);
  });

  it("folds legacy history/instructions into the base layer", () => {
    const doc = new Doc();
    const history = doc.getArray("history");
    const instructions = doc.getArray("instructions");
    history.push([{ id: "paint-brush", color: "red", radius: 5 }]);
    instructions.push([[{ action: "moveTo", data: [1, 2] }, { action: "lineTo", data: [3, 4] }, { action: "circle", data: [10, 10, 5] }]]);

    ensureSchema(doc);

    const records = Array.from(doc.getMap<StrokeRecord>("strokes").values());
    expect(records).toHaveLength(1);
    const rec = records[0];
    expect(rec.layerId).toBe(BASE_LAYER_ID);
    expect(rec.order).toBe(0);
    expect(rec.done).toBe(true);
    expect(rec.config.id).toBe("paint-brush");
    expect(rec.config.color).toBe("red");

    const geom = doc.getArray(strokeKey(rec.id)).toArray();
    expect(geom[0]).toEqual({ a: "p", x: 1, y: 2, p: 0.5 });
    expect(geom[2]).toEqual({ a: "ellipse", x: 5, y: 5, w: 10, h: 10 });

    // legacy arrays drained
    expect(doc.getArray("history").length).toBe(0);
    expect(doc.getArray("instructions").length).toBe(0);
  });

  it("maps legacy eraser entries to eraser config", () => {
    const doc = new Doc();
    doc.getArray("history").push([{ id: "eraser-tool", radius: 8 }]);
    ensureSchema(doc);
    const rec = Array.from(doc.getMap<StrokeRecord>("strokes").values())[0];
    expect(rec.config.id).toBe("eraser-tool");
    expect(rec.config.erase).toBe(true);
    expect(rec.config.radius).toBe(8);
  });

  it("survives a second ensureSchema after sync-side replay", () => {
    const doc = new Doc();
    doc.getArray("history").push([{ id: "paint-brush" }]);
    ensureSchema(doc);
    ensureSchema(doc);
    expect(doc.getMap("strokes").size).toBe(1);
  });
});

describe("removeChat", () => {
  it("deletes a non-empty chat array and stays idempotent", () => {
    const doc = new Doc();
    doc.getArray("chat").push([{ text: "hi" }]);
    removeChat(doc);
    expect(doc.getArray("chat").length).toBe(0);
    removeChat(doc);
    expect(doc.getArray("chat").length).toBe(0);
  });

  it("is a no-op on a doc without chat", () => {
    const doc = new Doc();
    removeChat(doc);
    expect(doc.getArray("chat").length).toBe(0);
  });
});

describe("nextOrder", () => {
  it("starts at 0 and increments past the max order", () => {
    const doc = new Doc();
    expect(nextOrder(doc)).toBe(0);
    doc.getMap("strokes").set("x", { id: "x", layerId: "base", order: 7, done: true, config: {} });
    expect(nextOrder(doc)).toBe(8);
  });
});

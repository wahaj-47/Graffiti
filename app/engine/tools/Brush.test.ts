import { Doc } from "yjs";
import { describe, expect, it } from "vitest";
import { PaintBrush } from "./PaintBrush";
import { Eraser } from "./Eraser";
import { ensureSchema } from "../schema";
import { getGProps } from "../decorators/GProperty";
import type { ToolRunContext } from "~/types";

const ctx: ToolRunContext = {
  getLayerId: () => "base",
  nextOrder: () => 0,
  sampleColor: () => null,
  setColor: () => {},
};

function newDoc(): Doc {
  const doc = new Doc();
  ensureSchema(doc);
  return doc;
}

describe("tool property surfaces", () => {
  it("paint brush exposes radius, opacity, smoothing and color", () => {
    const tool = new PaintBrush(newDoc(), { color: "#000000", radius: 10, opacity: 1, smoothing: 0.3 }, ctx);
    expect(getGProps(tool).map((p) => p.label)).toEqual(["Radius", "Opacity", "Smoothing", "Color"]);
  });

  it("eraser exposes radius, opacity, smoothing but no color", () => {
    const tool = new Eraser(newDoc(), { radius: 20, opacity: 1, smoothing: 0.3, erase: true }, ctx);
    expect(getGProps(tool).map((p) => p.label)).toEqual(["Radius", "Opacity", "Smoothing"]);
  });
});
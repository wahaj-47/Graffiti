import { Graphics } from "pixi.js";
import { extend } from "@pixi/react";
import { useYArray, useObserve } from "~/context/YContext";
import { strokeKey, type Instruction, type StrokeRecord } from "~/engine/schema";
import { registry } from "~/components/tool";

extend({ Graphics });

/** In-progress stroke drawn above the layer sprite, so collaborators see it live. */
export function LiveStroke({ record }: { record: StrokeRecord }) {
  const instructions = useYArray<Instruction>(strokeKey(record.id), "none");
  useObserve(instructions, "deep");

  const definition = registry[record.config.id as keyof typeof registry];
  if (!definition) return null;

  const draw = (g: Graphics) => {
    g.clear();
    definition.paint(g, instructions.toArray(), record.config as never);
    g.blendMode = record.config.erase === true ? "erase" : "normal";
  };

  return <pixiGraphics draw={draw} alpha={(record.config.opacity as number) ?? 1} />;
}

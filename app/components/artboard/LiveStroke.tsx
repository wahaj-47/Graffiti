import { Graphics } from "pixi.js";
import { extend } from "@pixi/react";
import { useEffect, useMemo } from "react";
import { useYArray, useObserve } from "~/context/YContext";
import { strokeKey, type Instruction, type StrokeRecord } from "~/engine/schema";
import { registry } from "~/components/tool";
import { points, strokeDirection } from "~/engine/brush/geometry";
import { setGrainDirection } from "~/engine/brush/grainFilter";
import { stampPlacements } from "~/engine/brushes/stamp";
import { getStampTexture } from "~/engine/brushes/stamps";

extend({ Graphics });

/** In-progress stroke drawn above the layer sprite, so collaborators see it live. */
export function LiveStroke({ record }: { record: StrokeRecord }) {
  const instructions = useYArray<Instruction>(strokeKey(record.id), "none");
  useObserve(instructions, "deep");

  const definition = registry[record.config.id as keyof typeof registry];

  // Texture filter for the in-progress stroke. Memoized so streaming instructions don't
  // reallocate it; the effect cleanup destroys it when the stroke unmounts (committed,
  // undone, or removed), so no shader leaks per live stroke.
  const filter = useMemo(
    () => definition?.shader?.(record.config, record.id, instructions.toArray()) ?? null,
    [definition, record.id, record.config],
  );
  useEffect(() => () => filter?.destroy(), [filter]);
  // Re-aim the streaks as the stroke grows; the uniform re-uploads each frame, so the
  // filter itself is never rebuilt per streaming instruction.
  useEffect(() => {
    if (filter) setGrainDirection(filter, strokeDirection(points(instructions.toArray())));
  });

  if (!definition) return null;

  // Stamp strokes render as image sprites (the Graphics API can't draw images).
  const config = record.config as { brushTexture?: string; stampId?: string; radius?: number };
  if (config.brushTexture === "stamp") {
    const texture = config.stampId ? getStampTexture(config.stampId) : null;
    if (!texture || !(texture.height > 0)) return null;
    const radius = config.radius ?? 10;
    const placements = stampPlacements(points(instructions.toArray()), radius);
    const scale = (2 * radius) / texture.height;
    return (
      <pixiContainer alpha={(record.config.opacity as number) ?? 1}>
        {placements.map((s, i) => (
          <pixiSprite key={i} texture={texture} x={s.x} y={s.y} scale={scale} />
        ))}
      </pixiContainer>
    );
  }

  const draw = (g: Graphics) => {
    g.clear();
    definition.paint(g, instructions.toArray(), record.config as never, record.id);
    g.blendMode = record.config.erase === true ? "erase" : "normal";
  };

  return <pixiGraphics draw={draw} alpha={(record.config.opacity as number) ?? 1} filters={filter ? [filter] : undefined} />;
}

import { Container, Graphics } from "pixi.js";
import { extend, useApplication, type PixiReactElementProps } from "@pixi/react";
import { useState } from "react";
import { useKeyPress } from "~/hooks/useKeys";
import { useMeta } from "~/context/YContext";
import { useLayers } from "~/context/LayerContext";
import { LayerRenderer } from "./LayerRenderer";

extend({ Container, Graphics });

export function ArtboardComponent(props: PixiReactElementProps<typeof Container>) {
  const [eventMode, setEventMode] = useState<"static" | "none">("static");
  useKeyPress(
    [" "],
    () => setEventMode("none"),
    () => setEventMode("static"),
  );
  const meta = useMeta();
  const { layerOrder } = useLayers();
  const { app } = useApplication();

  const width = meta.get("width") ?? 1920;
  const height = meta.get("height") ?? 1080;

  const background = (g: Graphics) => {
    g.clear();
    g.rect(0, 0, width, height);
    g.fill({ color: meta.get("background") ?? "#ffffff", alpha: 1 });
  };

  return (
    <pixiContainer eventMode={eventMode} {...props} hitArea={props.hitArea ?? app.screen}>
      <pixiGraphics draw={background} />
      {layerOrder.map((id) => (
        <LayerRenderer key={id} layerId={id} />
      ))}
    </pixiContainer>
  );
}

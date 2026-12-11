import { type PixiReactElementProps } from "@pixi/react";
import { Container, Graphics, Sprite } from "pixi.js";
import { Viewport } from "./engine/core/Viewport";
import { Layer } from "./engine/core/Layer";

declare module "@pixi/react" {
  interface PixiElements {
    pixiViewport: PixiReactElementProps<typeof Viewport>;
    pixiLayer: PixiReactElementProps<typeof Layer>;
    pixiContainer: PixiReactElementProps<typeof Container>;
    pixiGraphics: PixiReactElementProps<typeof Graphics>;
    pixiSprite: PixiReactElementProps<typeof Sprite>;
  }
}

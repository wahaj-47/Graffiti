import { type PixiReactElementProps } from "@pixi/react";
import { Container, Graphics, Sprite } from "pixi.js";
import { Viewport } from "./engine/core/Viewport";

declare module "@pixi/react" {
  interface PixiElements {
    pixiViewport: PixiReactElementProps<typeof Viewport>;
    pixiContainer: PixiReactElementProps<typeof Container>;
    pixiGraphics: PixiReactElementProps<typeof Graphics>;
    pixiSprite: PixiReactElementProps<typeof Sprite>;
  }
}

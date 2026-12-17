import { Application } from "@pixi/react";
import {
  Container,
  type Application as PixiApplication,
  type ContainerChild,
  type FederatedPointerEvent,
} from "pixi.js";
import { useCallback, useEffect, useRef } from "react";
import { useUndoManger } from "~/context/YContext";
import { useKeyPress } from "~/hooks/useKeys";
import { ViewportComponent as Viewport } from "~/components/viewport/Viewport";
import { ArtboardComponent as Artboard } from "~/components/artboard/Artboard";
import type { Viewport as PixiViewport } from "~/engine/core/Viewport";
import { useTool } from "~/context/ToolContext";
import { usePresence } from "~/context/PresenceContext";
import { useCanvasBridge } from "~/context/CanvasBridgeContext";
import { useViewport } from "~/context/ViewportContext";

export function Canvas({ width, height }: { width?: number; height?: number }) {
  const artboardRef = useRef<Container<ContainerChild>>(null);
  const bridge = useCanvasBridge();
  const viewportBridge = useViewport();
  const { setCursor } = usePresence();

  const lastCursor = useRef(0);

  // @pixi/react 8 applies width/height only at app.init(); later renders assign
  // inert properties, so panel resizes must be pushed imperatively. The bridge
  // app/viewport references fill in asynchronously, so every callback that
  // supplies one of them re-applies the current panel size.
  const applyPanelSize = useCallback(
    (w: number, h: number) => {
      bridge.getApp()?.renderer?.resize(w, h);
      viewportBridge.getViewport()?.resize(w, h);
    },
    [bridge, viewportBridge],
  );

  useEffect(() => {
    if (!width || !height) return;
    applyPanelSize(width, height);
  }, [width, height, applyPanelSize]);

  const handleAppInit = (application: PixiApplication) => {
    bridge.setApp(application);
    if (width && height) applyPanelSize(width, height);
  };

  const handleViewportRef = (instance: PixiViewport | null) => {
    viewportBridge.setViewport(instance);
    if (instance && width && height) applyPanelSize(width, height);
  };

  const { tool } = useTool();
  const onPointerDown = (event: FederatedPointerEvent) => tool.onPointerDown(event);
  const onPointerUp = (event: FederatedPointerEvent) => tool.onPointerUp(event);
  const onPointerUpOutside = (event: FederatedPointerEvent) => tool.onPointerUpOutside(event);
  const onPointerMove = (event: FederatedPointerEvent) => {
    tool.onPointerMove(event);
    const now = Date.now();
    if (now - lastCursor.current > 50) {
      lastCursor.current = now;
      const { x, y } = event.getLocalPosition(event.target);
      setCursor(x, y);
    }
  };
  const onPointerOver = (event: FederatedPointerEvent) => tool.onPointerOver(event);
  const onPointerOut = (event: FederatedPointerEvent) => tool.onPointerOut(event);
  const onPointerEnter = (event: FederatedPointerEvent) => tool.onPointerEnter(event);
  const onPointerLeave = (event: FederatedPointerEvent) => tool.onPointerLeave(event);
  const onPointerCancel = (event: FederatedPointerEvent) => tool.onPointerCancel(event);
  const onPointerTap = (event: FederatedPointerEvent) => tool.onPointerTap(event);

  const onMovedEnd = (viewport: PixiViewport) => {
    viewportBridge.setViewport(viewport);
    if (!artboardRef.current) return;
    artboardRef.current.hitArea = viewport.hitArea;
  };

  const undoManager = useUndoManger();
  useKeyPress(["ctrl+z"], () => undoManager.undo());
  useKeyPress(["ctrl+shift+z"], () => undoManager.redo());

  return (
    <Application
      width={width ?? 1280}
      height={height ?? 720}
      backgroundAlpha={0}
      onInit={handleAppInit}
      ref={(instance) => bridge.setApp(instance?.getApplication() ?? null)}
    >
      <Viewport ref={handleViewportRef} drag pinch wheel decelerate onMovedEnd={onMovedEnd}>
        <Artboard
          ref={artboardRef}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerUpOutside={onPointerUpOutside}
          onPointerMove={onPointerMove}
          onPointerOver={onPointerOver}
          onPointerOut={onPointerOut}
          onPointerEnter={onPointerEnter}
          onPointerLeave={onPointerLeave}
          onPointerCancel={onPointerCancel}
          onPointerTap={onPointerTap}
        ></Artboard>
      </Viewport>
    </Application>
  );
}

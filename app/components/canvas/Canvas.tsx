import { Application } from "@pixi/react";
import {
  Container,
  Rectangle,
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
import { RotateTool } from "~/engine/tools/RotateTool";
import type { Tool } from "~/engine/tools/Tool";
import { Rotate } from "~/components/tool";
import { boundingBox, mirroredRect, pivotPosition } from "~/engine/core/transforms";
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

  // Pointer events must reach every visible screen corner: keep the artboard's hitArea
  // covering the viewport while rotated or flipped. forceHitArea is pixi-viewport's
  // sanctioned permanent override; passing null restores the default world-bounds hitArea.
  const syncArtboardHitArea = useCallback(() => {
    const vp = viewportBridge.getViewport();
    const artboard = artboardRef.current;
    if (!vp || !artboard) return;
    const app = bridge.getApp();
    const w = app?.screen.width ?? 1280;
    const h = app?.screen.height ?? 720;
    let coverage: Rectangle;
    if (Math.abs(vp.rotation % (2 * Math.PI)) < 1e-6) {
      vp.forceHitArea = null;
      coverage = vp.hitArea as Rectangle;
    } else {
      const bbox = boundingBox([
        vp.toLocal({ x: 0, y: 0 }),
        vp.toLocal({ x: w, y: 0 }),
        vp.toLocal({ x: 0, y: h }),
        vp.toLocal({ x: w, y: h }),
      ]);
      coverage = new Rectangle(bbox.x, bbox.y, bbox.width, bbox.height);
      vp.forceHitArea = coverage;
    }
    const mirrored = mirroredRect(coverage, artboard.scale.x < 0);
    artboard.hitArea = new Rectangle(mirrored.x, mirrored.y, mirrored.width, mirrored.height);
  }, [bridge, viewportBridge]);

  const { tool, setTool, selectTool, ctx } = useTool();

  useEffect(() => {
    ctx.view = {
      getRotation: () => viewportBridge.getViewport()?.rotation ?? 0,
      getCenter: () => {
        const app = bridge.getApp();
        return { x: (app?.screen.width ?? 1280) / 2, y: (app?.screen.height ?? 720) / 2 };
      },
      setRotation: (radians) => {
        const vp = viewportBridge.getViewport();
        const app = bridge.getApp();
        if (!vp || !app) return;
        const center = { x: app.screen.width / 2, y: app.screen.height / 2 };
        const pos = pivotPosition(center, vp.scale.x, vp.toLocal(center), radians);
        vp.rotation = radians;
        vp.x = pos.x;
        vp.y = pos.y;
        syncArtboardHitArea();
      },
    };
    return () => {
      ctx.view = undefined;
    };
  }, [ctx]);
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
    const artboard = artboardRef.current;
    if (!artboard) return;
    const mirrored = mirroredRect(viewport.hitArea as Rectangle, artboard.scale.x < 0);
    artboard.hitArea = new Rectangle(mirrored.x, mirrored.y, mirrored.width, mirrored.height);
  };

  const undoManager = useUndoManger();
  useKeyPress(["ctrl+z"], () => undoManager.undo());
  useKeyPress(["ctrl+shift+z"], () => undoManager.redo());

  const prevToolRef = useRef<Tool<any> | null>(null);
  useKeyPress(
    ["r"],
    (event) => {
      // Auto-repeat returns early: the first press owns the session — it resets the drag
      // flag and records the tool to restore on keyup. A fresh press while Rotate is
      // already active clears prevToolRef so keyup never restores a stale tool.
      if (event.repeat) return; // auto-repeat: the first press owns this session
      RotateTool.dragged = false;
      if (tool.id === "rotate-tool") {
        // Rotate already active (e.g. Toolbar tap) — nothing to restore to.
        prevToolRef.current = null;
        return;
      }
      prevToolRef.current = tool;
      selectTool(Rotate);
    },
    () => {
      if (RotateTool.dragged && tool.id === "rotate-tool" && prevToolRef.current) setTool(prevToolRef.current);
    },
  );
  useKeyPress(["h"], () => {
    const artboard = artboardRef.current;
    if (!artboard) return;
    artboard.scale.x *= -1;
    syncArtboardHitArea();
  });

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

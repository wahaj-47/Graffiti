import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Canvas } from "./Canvas";
import { widthFor, pressureFor } from "~/engine/brush/geometry";
import { registry } from "~/components/tool";
import { useTool } from "~/context/ToolContext";
import { useViewport } from "~/context/ViewportContext";
import { PresenceOverlay } from "~/components/presence/PresenceOverlay";
import { ReferenceOverlay } from "~/components/references/ReferenceOverlay";
import { CommentOverlay } from "~/components/comments/CommentOverlay";

/** Dock panel content for the canvas: sizes the Pixi app to the panel and anchors DOM overlays to the canvas area. */
export function CanvasPanel() {
  const ref = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { tool } = useTool();
  const viewportBridge = useViewport();
  const cursorDef = registry[tool.getConfig().id as keyof typeof registry]?.cursor;
  // Stroke tools get a pointer-following ring sized to the brush radius instead of
  // the native cursor; other tools use their plain CSS cursor (e.g. crosshair).
  const isRing = cursorDef === "ring";

  // Measure before the first paint (layout effect + initial rect) so the Pixi app
  // never initialises at a fallback size, then keep it in sync with panel resizes.
  // Sizes are clamped to >= 1 so a collapsed panel cannot feed 0x0 into Pixi.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (width: number, height: number) =>
      setSize({ width: Math.max(1, width), height: Math.max(1, height) });
    const rect = el.getBoundingClientRect();
    measure(rect.width, rect.height);
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) measure(rect.width, rect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Ring position/size are mutated directly on the node — no React re-render per move.
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const ringEl = ringRef.current;
    const wrap = ref.current;
    if (!isRing || !ringEl || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const radius = Number((tool.getConfig() as { radius?: number }).radius ?? 0);
    // Same mapping StrokeTool records: pen pressure verbatim, mouse/touch full width.
    const pressure = pressureFor(event.pointerType, event.pressure);
    const zoom = viewportBridge.getViewport()?.scale.x ?? 1;
    // paintPoints draws strokes widthFor(pressure, radius) world-units wide,
    // so the ring matches the brush's actual footprint, not the raw radius.
    const diameter = Math.max(4, widthFor(pressure, radius) * zoom);
    ringEl.style.display = "block";
    ringEl.style.width = `${diameter}px`;
    ringEl.style.height = `${diameter}px`;
    ringEl.style.transform = `translate3d(${event.clientX - rect.left - diameter / 2}px, ${
      event.clientY - rect.top - diameter / 2
    }px, 0)`;
  };

  const hideRing = () => {
    if (ringRef.current) ringRef.current.style.display = "none";
  };

  return (
    <div
      ref={ref}
      className="relative h-full w-full overflow-hidden"
      style={isRing ? { cursor: "none" } : cursorDef ? { cursor: cursorDef } : undefined}
      onPointerMove={handlePointerMove}
      onPointerLeave={hideRing}
    >
      {size && <Canvas width={size.width} height={size.height} />}
      <PresenceOverlay />
      <ReferenceOverlay />
      <CommentOverlay />
      {isRing && (
        <div
          ref={ringRef}
          className="pointer-events-none absolute left-0 top-0 rounded-full border border-white shadow-[0_0_0_1px_rgba(0,0,0,0.75)]"
          style={{ display: "none" }}
        />
      )}
    </div>
  );
}
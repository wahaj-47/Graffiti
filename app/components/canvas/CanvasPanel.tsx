import { useLayoutEffect, useRef, useState } from "react";
import { Canvas } from "./Canvas";
import { PresenceOverlay } from "~/components/presence/PresenceOverlay";
import { ReferenceOverlay } from "~/components/references/ReferenceOverlay";
import { CommentOverlay } from "~/components/comments/CommentOverlay";

/** Dock panel content for the canvas: sizes the Pixi app to the panel and anchors DOM overlays to the canvas area. */
export function CanvasPanel() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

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

  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      {size && <Canvas width={size.width} height={size.height} />}
      <PresenceOverlay />
      <ReferenceOverlay />
      <CommentOverlay />
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Canvas } from "./Canvas";
import { PresenceOverlay } from "~/components/presence/PresenceOverlay";
import { ReferenceOverlay } from "~/components/references/ReferenceOverlay";
import { CommentOverlay } from "~/components/comments/CommentOverlay";

/** Dock panel content for the canvas: sizes the Pixi app to the panel and anchors DOM overlays to the canvas area. */
export function CanvasPanel() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1280, height: 720 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      <Canvas width={size.width} height={size.height} />
      <PresenceOverlay />
      <ReferenceOverlay />
      <CommentOverlay />
    </div>
  );
}

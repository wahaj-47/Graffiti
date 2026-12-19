import { useEffect, useState } from "react";
import type { ViewportContextType } from "~/context/ViewportContext";

/**
 * Re-renders the caller whenever the viewport's screen transform changes.
 *
 * DOM overlays (comment pins, reference images, presence cursors) position
 * elements with `viewport.toScreen` and must follow pan/zoom/rotate live.
 * pixi-viewport emits "moved"/"zoomed" but nothing on rotation, so the only
 * complete signal is diffing the transform itself; the rAF loop idles at
 * string-compare cost while the view is static.
 */
export function useViewportTick(bridge: ViewportContextType): void {
  const [, setTick] = useState(0);

  useEffect(() => {
    let lastSig = "";
    let raf = 0;
    const check = () => {
      const vp = bridge.getViewport();
      const sig = vp ? `${vp.x}|${vp.y}|${vp.scale.x}|${vp.rotation}` : "";
      if (sig !== lastSig) {
        lastSig = sig;
        setTick((t) => t + 1);
      }
      raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
    return () => cancelAnimationFrame(raf);
  }, [bridge]);
}

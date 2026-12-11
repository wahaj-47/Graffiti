import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "graffiti-panel-positions";

function loadPosition(id: string): { x: number; y: number } {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, { x: number; y: number }>;
    return stored[id] ?? { x: 0, y: 0 };
  } catch {
    return { x: 0, y: 0 };
  }
}

export function useDraggable(id = "default") {
  const [position, setPosition] = useState(() => loadPosition(id));
  const [delta, setDelta] = useState({ x: 0, y: 0 });
  const offset = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setPosition(loadPosition(id));
  }, [id]);

  const onPointerDown = (e: React.PointerEvent) => {
    offset.current = {
      x: e.clientX,
      y: e.clientY,
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const onPointerMove = (e: PointerEvent) => {
    setDelta({ x: e.clientX - offset.current.x, y: e.clientY - offset.current.y });
  };

  const onPointerUp = (e: PointerEvent) => {
    const next = { x: position.x + e.clientX - offset.current.x, y: position.y + e.clientY - offset.current.y };
    setPosition(next);
    setDelta({ x: 0, y: 0 });

    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, { x: number; y: number }>;
      stored[id] = next;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // storage unavailable; keep the in-memory position
    }

    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };

  const transform = {
    x: position.x + delta.x,
    y: position.y + delta.y,
  };

  return {
    transform,
    listeners: {
      onPointerDown,
    },
  };
}

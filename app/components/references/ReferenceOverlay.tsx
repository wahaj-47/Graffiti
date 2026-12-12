import { useRef, useState } from "react";
import { useYArray } from "~/context/YContext";
import { useViewport } from "~/context/ViewportContext";
import { layerId, type Reference } from "~/engine/schema";

const MAX_DIMENSION = 1200;

/** Reference images: data-URL images in the Yjs doc, draggable/resizable in world space. */
export function ReferenceOverlay() {
  const references = useYArray<Reference>("references", "deep");
  const bridge = useViewport();
  const viewport = bridge.getViewport();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const scale = viewport?.scale.x ?? 1;

  const addImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result as string;
      const image = new Image();
      image.onload = () => {
        const ratio = Math.min(MAX_DIMENSION / image.width, MAX_DIMENSION / image.height, 1);
        const w = image.width * ratio;
        const h = image.height * ratio;
        references.push([
          { id: layerId(), src, x: 100, y: 100, w, h, opacity: 0.5, visible: true },
        ]);
      };
      image.src = src;
    };
    reader.readAsDataURL(file);
  };

  const update = (id: string, patch: Partial<Reference>) => {
    const doc = references.doc;
    if (!doc) return;
    const index = references.toArray().findIndex((r) => r.id === id);
    if (index < 0) return;
    const current = references.toArray()[index];
    // One transaction per update so a drag stroke is a single undo entry.
    doc.transact(() => {
      references.delete(index, 1);
      references.insert(index, [{ ...current, ...patch }]);
    }, doc.clientID);
  };

  const selected = references.toArray().find((r) => r.id === selectedId);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) addImage(file);
          e.target.value = "";
        }}
      />

      {references.toArray().map((reference) => {
        if (!reference.visible) return null;
        const screen = viewport ? viewport.toScreen({ x: reference.x, y: reference.y }) : { x: reference.x, y: reference.y };
        return (
          <img
            key={reference.id}
            src={reference.src}
            alt="Reference"
            draggable={false}
            className="pointer-events-auto absolute border-2 border-transparent"
            style={{
              left: screen.x,
              top: screen.y,
              width: reference.w * scale,
              height: reference.h * scale,
              opacity: reference.opacity,
              cursor: "move",
              borderColor: reference.id === selectedId ? "#3b82f6" : "transparent",
            }}
            onPointerDown={(e) => {
              setSelectedId(reference.id);
              drag.current = { id: reference.id, dx: e.clientX, dy: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!drag.current || !viewport) return;
              const { id, dx, dy } = drag.current;
              const world = viewport.toLocal({ x: e.clientX, y: e.clientY });
              const prev = viewport.toLocal({ x: dx, y: dy });
              update(id, { x: reference.x + (world.x - prev.x), y: reference.y + (world.y - prev.y) });
              drag.current = { id, dx: e.clientX, dy: e.clientY };
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
          />
        );
      })}

      {selected && (
        <div className="pointer-events-auto absolute bottom-2 right-2 bg-zinc-800 rounded-md p-3 space-y-2 text-sm">
          <label className="flex items-center gap-2">
            Opacity
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={selected.opacity}
              onChange={(e) => update(selected.id, { opacity: Number(e.target.value) })}
            />
          </label>
          <label className="flex items-center gap-2">
            Size
            <input
              type="range"
              min={0.1}
              max={3}
              step={0.05}
              value={1}
              onChange={(e) => {
                const factor = Number(e.target.value);
                update(selected.id, { w: selected.w * factor, h: selected.h * factor });
              }}
            />
          </label>
          <div className="flex gap-2">
            <button
              className="text-zinc-300 hover:text-white"
              onClick={() => update(selected.id, { visible: false })}
            >
              Hide
            </button>
            <button
              className="text-red-400 hover:text-red-300"
              onClick={() => {
                const index = references.toArray().findIndex((r) => r.id === selected.id);
                if (index >= 0) references.delete(index, 1);
                setSelectedId(null);
              }}
            >
              Delete
            </button>
            <button className="text-zinc-300 hover:text-white" onClick={() => fileRef.current?.click()}>
              Add image
            </button>
          </div>
        </div>
      )}

      {!references.length && (
        <button
          className="pointer-events-auto absolute bottom-2 right-2 bg-zinc-800 rounded px-3 py-1 text-sm text-zinc-300 hover:text-white"
          onClick={() => fileRef.current?.click()}
        >
          Add reference image
        </button>
      )}
    </div>
  );
}

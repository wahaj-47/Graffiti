import { MessageSquareIcon } from "lucide-react";
import { useState } from "react";
import { useYDoc, useYMap } from "~/context/YContext";
import { useViewport } from "~/context/ViewportContext";
import { useViewportTick } from "~/hooks/useViewportTick";
import { usePresence } from "~/context/PresenceContext";
import { layerId, type Comment } from "~/engine/schema";

/** Comment pins anchored to world coordinates, stored in the Yjs `comments` map. */
export function CommentOverlay() {
  const comments = useYMap<Comment>("comments", "deep");
  const doc = useYDoc();
  const bridge = useViewport();
  useViewportTick(bridge);
  const viewport = bridge.getViewport();
  const { identity } = usePresence();

  const [placing, setPlacing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const update = (id: string, patch: Partial<Comment>) => {
    const entry = comments.get(id);
    if (!entry) return;
    doc.transact(() => {
      comments.set(id, { ...entry, ...patch });
    }, doc.clientID);
  };

  const place = (clientX: number, clientY: number) => {
    const world = viewport ? viewport.toLocal({ x: clientX, y: clientY }) : { x: clientX, y: clientY };
    const id = layerId();
    doc.transact(() => {
      comments.set(id, {
        id,
        x: world.x,
        y: world.y,
        name: identity.name,
        color: identity.color,
        text: "",
        ts: Date.now(),
      });
    }, doc.clientID);
    setSelectedId(id);
    setPlacing(false);
  };

  const selected = selectedId ? comments.get(selectedId) : null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from(comments.values()).map((c) => {
        const screen = viewport ? viewport.toScreen({ x: c.x, y: c.y }) : { x: c.x, y: c.y };
        return (
          <button
            key={c.id}
            className="pointer-events-auto absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-900 text-xs font-bold text-zinc-900 shadow"
            style={{ left: screen.x, top: screen.y, backgroundColor: c.color }}
            onClick={() => setSelectedId(c.id)}
            title={`${c.name}: ${c.text}`}
          >
            {c.name.slice(0, 1).toUpperCase()}
          </button>
        );
      })}

      {placing && (
        <div
          className="pointer-events-auto absolute inset-0 cursor-crosshair"
          onPointerDown={(e) => {
            // toLocal expects renderer-space (canvas-origin) coords; clientX/Y are window-
            // origin and the panel sits below the top bar and right of the tool strip.
            const rect = e.currentTarget.getBoundingClientRect();
            place(e.clientX - rect.left, e.clientY - rect.top);
          }}
        />
      )}

      <button
        className="pointer-events-auto absolute bottom-2 left-2 flex items-center gap-1 rounded bg-zinc-800 px-3 py-1 text-sm text-zinc-300 hover:text-white"
        onClick={() => setPlacing((p) => !p)}
        title="Add comment pin"
      >
        <MessageSquareIcon size={14} />
        {placing ? "Click canvas" : "Comment"}
      </button>

      {selected && (
        <div className="pointer-events-auto absolute bottom-12 left-2 w-64 space-y-2 rounded-md bg-zinc-800 p-3 text-sm">
          <div className="flex justify-between text-xs">
            <span style={{ color: selected.color }}>{selected.name}</span>
            <button className="text-zinc-400 hover:text-white" onClick={() => setSelectedId(null)}>
              Close
            </button>
          </div>
          <textarea
            className="h-20 w-full rounded bg-zinc-900 p-2 text-zinc-200 outline-none"
            value={selected.text}
            autoFocus
            placeholder="Write a comment…"
            onChange={(e) => update(selected.id, { text: e.target.value })}
          />
          <button
            className="text-red-400 hover:text-red-300"
            onClick={() => {
              doc.transact(() => {
                comments.delete(selected.id);
              }, doc.clientID);
              setSelectedId(null);
            }}
          >
            Delete pin
          </button>
        </div>
      )}
    </div>
  );
}

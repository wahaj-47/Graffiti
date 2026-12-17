import { useState } from "react";
import { DownloadIcon, Maximize2Icon, Redo2Icon, Undo2Icon } from "lucide-react";
import { RenderTexture, Sprite } from "pixi.js";
import { useMeta, useYArray, useYDoc, useYMap, useUndoManger } from "~/context/YContext";
import { useLayers } from "~/context/LayerContext";
import { useCanvasBridge } from "~/context/CanvasBridgeContext";
import { usePresence } from "~/context/PresenceContext";
import { registry } from "~/components/tool";
import { strokeKey, type Instruction, type StrokeRecord } from "~/engine/schema";

export function TopBar() {
  const meta = useMeta();
  const layers = useYMap("layers", "none");
  const layerOrder = useYArray<string>("layerOrder", "none");
  // deep-observe strokes so undo/redo stack changes re-render the indicator buttons
  useYMap("strokes", "deep");
  const undoManager = useUndoManger();
  const { textures } = useLayers();
  const bridge = useCanvasBridge();
  const doc = useYDoc();
  const { users, identity } = usePresence();

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(meta.get("title") ?? "Untitled");
  const [canvasPanel, setCanvasPanel] = useState(false);
  const [w, setW] = useState(String(meta.get("width") ?? 1920));
  const [h, setH] = useState(String(meta.get("height") ?? 1080));

  const applyResize = () => {
    const clamp = (v: string) => Math.min(4096, Math.max(64, Math.round(Number(v) || 1920)));
    meta.set("width", clamp(w));
    meta.set("height", clamp(h));
    setCanvasPanel(false);
  };

  const exportPng = () => {
    const app = bridge.getApp();
    if (!app) return;

    const width = meta.get("width") ?? 1920;
    const height = meta.get("height") ?? 1080;

    const composite = RenderTexture.create({ width, height });
    const ids = Array.from(new Set(layerOrder.toArray()));
    const records = Array.from(doc.getMap<StrokeRecord>("strokes").values());

    for (const id of ids) {
      const layer = layers.get(id);
      const rt = textures.get(id);
      if (!layer?.visible || !rt) continue;

      const sprite = new Sprite(rt);
      sprite.alpha = layer.opacity;
      app.renderer.render({ container: sprite, target: composite, clear: false });
      sprite.destroy();
    }

    const canvas = app.renderer.extract.canvas(composite);
    const link = document.createElement("a");
    link.download = `${title || "graffiti"}.png`;
    link.href = (canvas as HTMLCanvasElement).toDataURL("image/png");
    link.click();

    composite.destroy(true);
  };

  const saveTitle = () => {
    meta.set("title", title);
    setEditing(false);
  };

  return (
    <div className="flex items-center gap-3 border-b border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm">
      {editing ? (
        <input
          className="bg-zinc-800 rounded px-2 py-1 outline-none"
          value={title}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") saveTitle();
          }}
        />
      ) : (
        <button
          className="font-semibold text-zinc-200"
          onClick={() => {
            setTitle(meta.get("title") ?? "Untitled");
            setEditing(true);
          }}
          title="Rename piece"
        >
          {meta.get("title") ?? "Untitled"}
        </button>
      )}

      <button
        className="text-zinc-400 hover:text-white disabled:text-zinc-600 disabled:hover:text-zinc-600"
        onClick={() => undoManager.undo()}
        disabled={!undoManager.canUndo()}
        title="Undo (Ctrl+Z)"
        aria-label="Undo"
      >
        <Undo2Icon size={16} />
      </button>
      <button
        className="text-zinc-400 hover:text-white disabled:text-zinc-600 disabled:hover:text-zinc-600"
        onClick={() => undoManager.redo()}
        disabled={!undoManager.canRedo()}
        title="Redo (Ctrl+Shift+Z)"
        aria-label="Redo"
      >
        <Redo2Icon size={16} />
      </button>
      <button className="flex items-center gap-1 text-zinc-400 hover:text-white" onClick={exportPng} title="Export PNG">
        <DownloadIcon size={16} /> Export
      </button>

      <div className="relative">
        <button
          className="flex items-center gap-1 text-zinc-400 hover:text-white"
          onClick={() => {
            setW(String(meta.get("width") ?? 1920));
            setH(String(meta.get("height") ?? 1080));
            setCanvasPanel(true);
          }}
          title="Canvas size"
        >
          <Maximize2Icon size={16} /> Canvas
        </button>
        {canvasPanel && (
          <div className="absolute top-8 left-0 z-10 flex items-center gap-2 rounded-md bg-zinc-800 p-2 text-xs">
            <label className="flex items-center gap-1 text-zinc-400">
              W
              <input
                className="w-14 rounded bg-zinc-900 px-1 py-0.5 text-zinc-200"
                value={w}
                inputMode="numeric"
                onChange={(e) => setW(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-1 text-zinc-400">
              H
              <input
                className="w-14 rounded bg-zinc-900 px-1 py-0.5 text-zinc-200"
                value={h}
                inputMode="numeric"
                onChange={(e) => setH(e.target.value)}
              />
            </label>
            <button className="text-zinc-300 hover:text-white" onClick={applyResize}>
              Apply
            </button>
            <button className="text-zinc-400 hover:text-white" onClick={() => setCanvasPanel(false)}>
              Close
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 text-zinc-400" title="People here">
        <span className="inline-block size-2 rounded-full bg-green-500" />
        {users.length + 1} online
      </div>

      <span style={{ color: identity.color }}>
        {identity.name}
      </span>

      <button
        className="text-zinc-400 hover:text-white"
        onClick={() => navigator.clipboard.writeText(window.location.href)}
        title="Copy share link"
      >
        Share
      </button>
    </div>
  );
}

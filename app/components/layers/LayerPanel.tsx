import { EyeIcon, EyeOffIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { MAX_LAYERS, useLayers } from "~/context/LayerContext";
import { LAYER_BLEND_MODES, type LayerBlendMode } from "~/engine/schema";

export function LayerPanel() {
  const { layerOrder, layers, activeLayerId, setActiveLayerId, addLayer, removeLayer, reorderLayer, setLayerProps } =
    useLayers();

  const topToBottom = [...layerOrder].reverse();
  const atLimit = layerOrder.length >= MAX_LAYERS;

  return (
    <div className="space-y-2 p-3">
      <div className="flex justify-end">
        <button
          className="text-zinc-400 hover:text-white disabled:opacity-40 disabled:hover:text-zinc-400"
          disabled={atLimit}
          onClick={addLayer}
          title={atLimit ? `Layer limit (${MAX_LAYERS}) reached` : "Add layer"}
          aria-label="Add layer"
        >
          <PlusIcon size={16} />
        </button>
      </div>

      {topToBottom.map((id) => {
        const layer = layers.get(id);
        if (!layer) return null;

        return (
          <div
            key={id}
            className={`flex items-center gap-1 text-sm rounded px-1 ${
              id === activeLayerId ? "bg-zinc-700" : "hover:bg-zinc-800"
            }`}
            onClick={() => setActiveLayerId(id)}
          >
            <button
              className="text-zinc-400"
              title={layer.visible ? "Hide layer" : "Show layer"}
              aria-label={layer.visible ? "Hide layer" : "Show layer"}
              onClick={(e) => {
                e.stopPropagation();
                setLayerProps(id, { visible: !layer.visible });
              }}
            >
              {layer.visible ? <EyeIcon size={14} /> : <EyeOffIcon size={14} />}
            </button>

            <input
              className="bg-transparent flex-1 min-w-0 text-sm outline-none"
              value={layer.name}
              onChange={(e) => setLayerProps(id, { name: e.target.value })}
            />

            <select
              className="shrink-0 max-w-20 bg-zinc-800 text-xs rounded px-0.5 outline-none hover:bg-zinc-700"
              value={layer.blendMode ?? "normal"}
              title="Blend mode"
              onChange={(e) => setLayerProps(id, { blendMode: e.target.value as LayerBlendMode })}
            >
              {LAYER_BLEND_MODES.map((mode) => (
                <option key={mode} value={mode} className="bg-zinc-800">
                  {mode}
                </option>
              ))}
            </select>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={layer.opacity}
              className="w-12 shrink-0"
              title={`Opacity ${Math.round(layer.opacity * 100)}%`}
              onChange={(e) => setLayerProps(id, { opacity: Number(e.target.value) })}
            />

            <button
              className="shrink-0 text-zinc-400"
              title="Move up"
              aria-label="Move layer up"
              onClick={(e) => {
                e.stopPropagation();
                reorderLayer(id, 1);
              }}
            >
              ▲
            </button>
            <button
              className="shrink-0 text-zinc-400"
              title="Move down"
              aria-label="Move layer down"
              onClick={(e) => {
                e.stopPropagation();
                reorderLayer(id, -1);
              }}
            >
              ▼
            </button>
            {layerOrder.length > 1 && (
              <button
                className="shrink-0 text-zinc-400"
                title="Delete layer"
                aria-label="Delete layer"
                onClick={(e) => {
                  e.stopPropagation();
                  removeLayer(id);
                }}
              >
                <Trash2Icon size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

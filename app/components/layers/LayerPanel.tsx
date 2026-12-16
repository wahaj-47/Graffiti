import { EyeIcon, EyeOffIcon, GripVertical, PlusIcon, Trash2Icon } from "lucide-react";
import { useLayers } from "~/context/LayerContext";
import { useDraggable } from "~/hooks/useDraggable";

export function LayerPanel() {
  const { layerOrder, layers, activeLayerId, setActiveLayerId, addLayer, removeLayer, reorderLayer, setLayerProps } =
    useLayers();
  const { transform, listeners } = useDraggable("layers");

  const style = { transform: `translate(${transform.x}px, ${transform.y}px)` };

  const topToBottom = [...layerOrder].reverse();

  return (
    <div className="absolute bottom-2 left-2 w-56 bg-zinc-800 rounded-md p-3 space-y-2" style={style}>
      <div className="flex justify-between items-center">
        <h4>Layers</h4>
        <div className="flex gap-1">
          <button
            className="text-zinc-400 hover:text-white"
            onClick={addLayer}
            title="Add layer"
            aria-label="Add layer"
          >
            <PlusIcon size={16} />
          </button>
          <GripVertical className="cursor-grab text-zinc-400" {...listeners} />
        </div>
      </div>

      {topToBottom.map((id) => {
        const layer = layers.get(id);
        if (!layer) return null;

        return (
          <div
            key={id}
            className={`flex items-center gap-1 text-sm rounded px-1 ${
              id === activeLayerId ? "bg-zinc-700" : "hover:bg-zinc-750"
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

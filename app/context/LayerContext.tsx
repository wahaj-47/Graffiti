import {
  createContext,
  useContext,
  useRef,
  useState,
  type Dispatch,
  type PropsWithChildren,
  type SetStateAction,
} from "react";
import { RenderTexture } from "pixi.js";
import { Map as YMap } from "yjs";
import { useYArray, useYMap } from "./YContext";
import { useCanvasBridge } from "./CanvasBridgeContext";
import { layerId, strokeKey, type LayerMeta, type StrokeRecord } from "~/engine/schema";
import { inkMaskFromPixels } from "~/engine/brush/floodfill";

export type LayerTextures = Map<string, RenderTexture>;

type LayersContextType = {
  layers: YMap<LayerMeta>;
  layerOrder: string[];
  activeLayerId: string;
  setActiveLayerId: (id: string) => void;
  textures: LayerTextures;
  addLayer: () => void;
  removeLayer: (id: string) => void;
  reorderLayer: (id: string, delta: number) => void;
  setLayerProps: (id: string, props: Partial<Omit<LayerMeta, "id">>) => void;
  sampleColor: (x: number, y: number) => string | null;
  readInkMask: (width: number, height: number) => Uint8Array | null;
};

const LayerContext = createContext<LayersContextType | null>(null);

export const MAX_LAYERS = 60; // Magma parity: free canvases cap at 60 layers

export function LayerProvider({ children }: PropsWithChildren) {
  const layers = useYMap<LayerMeta>("layers", "deep");
  const layerOrder = useYArray<string>("layerOrder", "deep");
  const bridge = useCanvasBridge();

  // No memo: the YArray identity is stable, so a memo keyed on it is dead. The deep-observe in useYArray re-renders this provider on every layerOrder change.
  const ids = Array.from(new Set(layerOrder.toArray()));
  const [activeLayerId, setActiveLayerId] = useState<string>("base");
  const textures = useRef<LayerTextures>(new Map()).current;

  const current = ids.includes(activeLayerId) ? activeLayerId : (ids[ids.length - 1] ?? "base");

  const value: LayersContextType = {
    layers,
    layerOrder: ids,
    activeLayerId: current,
    setActiveLayerId: setActiveLayerId,
    textures,
    addLayer: () => {
      if (layerOrder.length >= MAX_LAYERS) return;
      const id = layerId();
      const count = layers.size;
      layers.set(id, { id, name: `Layer ${count + 1}`, visible: true, opacity: 1 });
      layerOrder.push([id]);
      setActiveLayerId(id);
    },
    removeLayer: (id: string) => {
      const doc = layers.doc;
      if (!doc) return;
      const strokes = doc.getMap<StrokeRecord>("strokes");
      doc.transact(() => {
        for (const record of Array.from(strokes.values())) {
          if (record && record.layerId === id) {
            strokes.delete(record.id);
            const geometry = doc.getArray(strokeKey(record.id));
            geometry.delete(0, geometry.length);
          }
        }
        layers.delete(id);
        const index = layerOrder.toArray().indexOf(id);
        if (index >= 0) layerOrder.delete(index, 1);
      }, doc.clientID);
      textures.delete(id);
    },
    reorderLayer: (id: string, delta: number) => {
      const order = layerOrder.toArray();
      const index = order.indexOf(id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= order.length) return;
      order.splice(index, 1);
      order.splice(target, 0, id);
      layerOrder.delete(0, layerOrder.length);
      layerOrder.push(order);
    },
    setLayerProps: (id: string, props: Partial<Omit<LayerMeta, "id">>) => {
      const layer = layers.get(id);
      if (!layer) return;
      layers.set(id, { ...layer, ...props });
    },
    sampleColor: (x: number, y: number) => {
      const app = bridge.getApp();
      if (!app) return null;

      for (let i = ids.length - 1; i >= 0; i--) {
        const id = ids[i];
        const layer = layers.get(id);
        if (!layer?.visible) continue;
        const rt = textures.get(id);
        if (!rt) continue;

        const px = Math.floor(x);
        const py = Math.floor(y);
        if (px < 0 || py < 0 || px >= rt.width || py >= rt.height) continue;

        const { pixels } = app.renderer.extract.pixels({ target: rt });
        const index = (py * rt.width + px) * 4;
        if (pixels[index + 3] === 0) continue;

        return (
          "#" +
          [pixels[index], pixels[index + 1], pixels[index + 2]].map((v) => v.toString(16).padStart(2, "0")).join("")
        );
      }
      return null;
    },
    readInkMask: (width: number, height: number) => {
      const app = bridge.getApp();
      if (!app) return null;
      const rt = textures.get(current);
      if (!rt) return null;

      const { pixels, width: sourceWidth, height: sourceHeight } = app.renderer.extract.pixels({ target: rt });
      return inkMaskFromPixels(pixels, sourceWidth, sourceHeight, width, height);
    },
  };

  return <LayerContext.Provider value={value}>{children}</LayerContext.Provider>;
}

export function useLayers(): LayersContextType {
  const context = useContext(LayerContext);
  if (!context) {
    throw new Error("Layer hooks must be used within a LayerProvider");
  }
  return context;
}

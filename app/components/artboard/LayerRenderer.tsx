import { Container, RenderTexture, Sprite } from "pixi.js";
import { extend, useApplication } from "@pixi/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useYDoc, useYMap } from "~/context/YContext";
import { useLayers } from "~/context/LayerContext";
import { registry } from "~/components/tool";
import { paintStroke, clearTexture } from "~/engine/brush/painter";
import { onStampsChanged, preloadStamps } from "~/engine/brushes/stamps";
import { strokeKey, type Instruction, type LayerMeta, type StrokeRecord } from "~/engine/schema";
import { LiveStroke } from "./LiveStroke";

extend({ Container, Sprite, RenderTexture });

export function LayerRenderer({ layerId }: { layerId: string }) {
  const doc = useYDoc();
  const layers = useYMap<LayerMeta>("layers", "none");
  const meta = useYMap("meta", "deep"); // resize must re-render to rebuild textures
  const { textures } = useLayers();
  // Re-renders once the Pixi app finishes initializing, so strokes that load
  // before the app is ready still get painted.
  const { app } = useApplication();

  const layer = layers.get(layerId);
  const width = meta.get("width") ?? 1920;
  const height = meta.get("height") ?? 1080;

  const rt = useMemo(() => RenderTexture.create({ width, height }), [width, height]);
  const painted = useRef<string[]>([]);

  useEffect(() => {
    textures.set(layerId, rt);
    painted.current = []; // fresh texture: force a full rebuild
    return () => {
      textures.delete(layerId);
      rt.destroy(true);
    };
  }, [rt, layerId, textures]);

  // Committed stamp strokes render from a module-level texture cache. Make sure it is
  // populated even when the Brushes panel (DetailsPanel) is closed, by preloading on mount
  // and whenever the synced stamp set changes. The onStampsChanged rebuild below repaints
  // once a texture actually decodes.
  useEffect(() => {
    const stamps = doc.getMap<string>("stamps");
    const schedule = () => {
      void preloadStamps(doc);
    };
    stamps.observeDeep(schedule);
    schedule();
    return () => {
      stamps.unobserveDeep(schedule);
    };
  }, [doc]);

  // A persisted stamp stroke can paint before its texture decodes (preload is async), and the
  // append-only repaint below would then skip it forever. Rebuild the layer when a stamp loads.
  const [, setStampVersion] = useState(0);
  useEffect(() => {
    if (!app) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onStampsChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        clearTexture(app.renderer, rt);
        painted.current = [];
        setStampVersion((v) => v + 1);
      }, 50);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [app, rt]);

  const strokes = useYMap<StrokeRecord>("strokes", "deep");
  // No memo: the YMap identity is stable, so a memo keyed on it is dead.
  // The deep-observe above already re-renders this component on every stroke change.
  const committed = Array.from(strokes.values())
    .filter((record) => record && record.layerId === layerId && record.done)
    .sort((a, b) => a.order - b.order);

  useEffect(() => {
    if (!app) return;

    const ids = committed.map((record) => record.id);
    const previous = painted.current;

    const isAppend = ids.length >= previous.length && previous.every((id, i) => ids[i] === id);

    if (!isAppend) {
      clearTexture(app.renderer, rt);
      painted.current = [];
    }

    // painted.current is always a prefix of committed (strokes are append-only),
    // so start at the cursor instead of re-scanning every painted id per record.
    for (let i = painted.current.length; i < committed.length; i++) {
      const record = committed[i];
      const definition = registry[record.config.id as keyof typeof registry];
      if (!definition) continue;
      const instructions = doc.getArray<Instruction>(strokeKey(record.id)).toArray();
      // paintStroke detaches the filter once the scratch render is done, so it is ours
      // to destroy here — otherwise one shader leaks per rasterized stroke.
      const filter = definition.shader?.(record.config, record.id, instructions) ?? null;
      paintStroke(app.renderer, rt, record, instructions, definition.paint, filter);
      filter?.destroy();
      painted.current.push(record.id);
    }
  });

  const live = Array.from(strokes.values()).filter((record) => record && record.layerId === layerId && !record.done);

  return (
    <pixiContainer alpha={layer?.opacity ?? 1} visible={layer?.visible ?? true} blendMode={layer?.blendMode ?? "normal"}>
      <pixiSprite texture={rt} />
      {live.map((record) => (
        <LiveStroke key={record.id} record={record} />
      ))}
    </pixiContainer>
  );
}

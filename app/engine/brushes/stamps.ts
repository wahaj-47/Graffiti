import { Assets, Texture } from "pixi.js";
import type { Doc } from "yjs";

/** Synced Yjs map name for imported brush-tip images. */
const STAMPS_MAP = "stamps";

/** Decode cache. Populated by `loadStampTexture`; renderers read it synchronously. */
const textures = new Map<string, Texture>();

type StampsListener = () => void;
const listeners = new Set<StampsListener>();

/** Subscribe to texture-cache changes (a stamp finished decoding). Returns an unsubscribe fn. */
export function onStampsChanged(listener: StampsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyStampsChanged(): void {
  for (const listener of listeners) listener();
}

function getStampsMap(doc: Doc) {
  return doc.getMap<string>(STAMPS_MAP);
}

/** Store a stamp image (data URL) in the synced Yjs doc. Non-undoable origin. */
export function saveStamp(doc: Doc, id: string, dataUrl: string): void {
  const stamps = getStampsMap(doc);
  doc.transact(() => {
    stamps.set(id, dataUrl);
  }, "stamps");
}

/** Remove a stamp from the synced doc and the decode cache. */
export function removeStamp(doc: Doc, id: string): void {
  const stamps = getStampsMap(doc);
  doc.transact(() => {
    stamps.delete(id);
  }, "stamps");
  textures.delete(id);
}

/** Read a stamp's data URL from the synced doc. */
export function getStampDataUrl(doc: Doc, id: string): string | null {
  const stamps = getStampsMap(doc);
  return stamps.get(id) ?? null;
}

function listStampIds(doc: Doc): string[] {
  return Array.from(getStampsMap(doc).keys());
}

/** Synchronous cache read for renderers; `null` until the texture has loaded. */
export function getStampTexture(id: string): Texture | null {
  return textures.get(id) ?? null;
}

/** Decode the stored PNG into a cached Pixi texture. Resolves `null` if missing or undecodable. */
export function loadStampTexture(doc: Doc, id: string): Promise<Texture | null> {
  const cached = textures.get(id);
  if (cached) return Promise.resolve(cached);
  const dataUrl = getStampDataUrl(doc, id);
  if (!dataUrl) return Promise.resolve(null);
  return Assets.load(dataUrl)
    .then((texture) => {
      const t = texture as Texture;
      textures.set(id, t);
      notifyStampsChanged();
      return t;
    })
    .catch(() => null);
}

/** Warm the cache for every stamp in the doc (call when the brush UI mounts / after sync). */
export async function preloadStamps(doc: Doc): Promise<void> {
  await Promise.all(listStampIds(doc).map((id) => loadStampTexture(doc, id)));
}
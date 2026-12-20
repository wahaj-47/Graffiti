import { HocuspocusProvider } from "@hocuspocus/provider";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { Array, UndoManager, type AbstractType, type Doc, type Map } from "yjs";
import { ensureSchema, removeChat, type PieceMeta } from "~/engine/schema";

type ObserverKind = "deep" | "shallow" | "none";

type YContextType = {
  doc: Doc;
  provider: HocuspocusProvider;
  undoManager: UndoManager;
};

type YProviderType = {
  path: string;
  name: string;
};

type YProviderProps = PropsWithChildren<YProviderType>;

const YContext = createContext<YContextType | null>(null);

export function YProvider({ name, path, children }: YProviderProps) {
  const [context, setContext] = useState<YContextType | null>(null);

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const url = `${protocol}//${host}${path}`;

    const provider = new HocuspocusProvider({
      url,
      name,
    });

    const undoManager: UndoManager = new UndoManager(provider.document, {
      captureTimeout: 100,
      trackedOrigins: new Set([provider.document.clientID]),
    });

    // Migration, schema init, and chat cleanup must run after the doc is
    // synced, so legacy docs are read before they are folded into the v2 shape
    // and stale chat arrays exist before they are deleted.
    // NOTE: @hocuspocus/provider 3.x emits "synced" (payload { state }), not "sync".
    const onSynced = () => {
      ensureSchema(provider.document);
      removeChat(provider.document);
    };
    provider.on("synced", onSynced);

    setContext({
      provider: provider,
      doc: provider.document,
      undoManager: undoManager,
    });

    return () => {
      provider.off("synced", onSynced);
      provider.destroy();
    };
  }, [name, path]);

  if (context == null) return null;

  return <YContext.Provider value={context}>{children}</YContext.Provider>;
}

export function useYProvider(): HocuspocusProvider {
  const context = useContext(YContext);
  if (!context) {
    throw new Error("Y hooks must be used within a YProvider");
  }
  return context.provider;
}

export function useYDoc(): Doc {
  const context = useContext(YContext);
  if (!context) {
    throw new Error("Y hooks must be used within a HocuspocusProvider");
  }
  return context.doc;
}

export function useUndoManger(): UndoManager {
  const context = useContext(YContext);
  if (!context) {
    throw new Error("Y hooks must be used within a HocuspocusProvider");
  }
  return context.undoManager;
}

export function useMeta(): Map<any> {
  return useYMap<any>("meta", "deep");
}

export function useYArray<T = any>(name: string, kind: ObserverKind = "deep"): Array<T> {
  const doc = useYDoc();
  const array = useMemo(() => doc.getArray<T>(name), [doc, name]);
  useObserve(array, kind);
  return array;
}

export function useYMap<T = any>(name: string, kind: ObserverKind = "deep"): Map<T> {
  const doc = useYDoc();
  const map = useMemo(() => doc.getMap<T>(name), [doc, name]);
  useObserve(map, kind);
  return map;
}

export function useObserve(object: AbstractType<any>, kind: ObserverKind = "deep") {
  const redraw = useRedraw();

  useEffect(() => {
    switch (kind) {
      case "deep":
        object.observeDeep(redraw);
        return () => object.unobserveDeep(redraw);
      case "shallow":
        object.observe(redraw);
        return () => object.unobserve(redraw);
      default:
        return undefined;
    }
  }, [object, kind, redraw]);
}

function useRedraw() {
  const [count, setCount] = useState(0);
  return useCallback(() => setCount((prevCount) => prevCount + 1), [setCount]);
}

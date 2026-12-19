import { createContext, useContext, useRef, type PropsWithChildren } from "react";
import type { Application } from "pixi.js";

type CanvasBridgeType = {
  getApp(): Application | null;
  setApp(app: Application | null): void;
};

const CanvasBridgeContext = createContext<CanvasBridgeType | null>(null);

export function CanvasBridgeProvider({ children }: PropsWithChildren) {
  // A stable holder: closures that capture `bridge` must keep writing to the
  // same object the context hands out.
  const app = useRef<Application | null>(null);

  const value = {
    getApp: () => app.current,
    setApp: (next: Application | null) => {
      app.current = next;
    },
  };

  return <CanvasBridgeContext.Provider value={value}>{children}</CanvasBridgeContext.Provider>;
}

export function useCanvasBridge(): CanvasBridgeType {
  const context = useContext(CanvasBridgeContext);
  if (!context) {
    throw new Error("Canvas bridge hooks must be used within a CanvasBridgeProvider");
  }
  return context;
}

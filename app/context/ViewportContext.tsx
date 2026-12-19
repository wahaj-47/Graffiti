import { createContext, useContext, type PropsWithChildren } from "react";
import type { Viewport } from "~/engine/core/Viewport";

export type ViewportContextType = {
  getViewport(): Viewport | null;
  setViewport(viewport: Viewport | null): void;
};

const ViewportContext = createContext<ViewportContextType | null>(null);

export function ViewportProvider({ children }: PropsWithChildren) {
  const viewport = { current: null as Viewport | null };

  const value = {
    getViewport: () => viewport.current,
    setViewport: (next: Viewport | null) => {
      viewport.current = next;
    },
  };

  return <ViewportContext.Provider value={value}>{children}</ViewportContext.Provider>;
}

export function useViewport(): ViewportContextType {
  const context = useContext(ViewportContext);
  if (!context) {
    throw new Error("Viewport hooks must be used within a ViewportProvider");
  }
  return context;
}

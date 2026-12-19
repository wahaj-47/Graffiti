import { createContext, useContext, useRef, type PropsWithChildren } from "react";
import type { Viewport } from "~/engine/core/Viewport";

export type ViewportContextType = {
  getViewport(): Viewport | null;
  setViewport(viewport: Viewport | null): void;
};

const ViewportContext = createContext<ViewportContextType | null>(null);

export function ViewportProvider({ children }: PropsWithChildren) {
  // A stable holder: closures that capture `bridge` (e.g. []-deps effects) must
  // keep writing to the same object the context hands out.
  const viewport = useRef<Viewport | null>(null);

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

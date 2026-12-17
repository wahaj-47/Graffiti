import { DockviewReact, themeDark } from "dockview-react";
import type { DockviewReadyEvent, IDockviewPanelProps } from "dockview-react";
import { type FunctionComponent, useCallback, useEffect, useState } from "react";
import { Toolbar } from "~/components/toolbar/Toolbar";
import { DetailsPanel } from "~/components/details/DetailsPanel";
import { LayerPanel } from "~/components/layers/LayerPanel";
import { ChatPanel } from "~/components/chat/ChatPanel";
import { CanvasPanel } from "~/components/canvas/CanvasPanel";
import { addDefaultPanels } from "./defaultPanels";
import { loadLayout, saveLayout } from "./persistence";

const PANEL_COMPONENTS: Record<string, FunctionComponent<IDockviewPanelProps>> = {
  canvas: CanvasPanel,
  tools: Toolbar,
  properties: DetailsPanel,
  layers: LayerPanel,
  chat: ChatPanel,
};

/**
 * Dockview host for the editor shell. Client-only: the piece route is SSR-rendered,
 * so the first render (server and client) shows a placeholder and the dock mounts
 * after hydration.
 */
export function DockLayout() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const onReady = useCallback((event: DockviewReadyEvent) => {
    const { api } = event;
    const saved = loadLayout();
    try {
      if (saved) {
        api.fromJSON(saved);
      } else {
        addDefaultPanels(api);
      }
    } catch {
      // Stored JSON parsed but failed shape validation — fall back to defaults.
      addDefaultPanels(api);
    }
    api.onDidLayoutChange(() => saveLayout(api));
  }, []);

  if (!mounted) {
    return <div className="h-full w-full bg-zinc-900" />;
  }

  return <DockviewReact theme={themeDark} components={PANEL_COMPONENTS} onReady={onReady} />;
}

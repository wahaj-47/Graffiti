import type { Route } from "./+types/piece.$id";
import { TopBar } from "~/components/topbar/TopBar";
import { DockLayout } from "~/components/dock/DockLayout";
import { ToolProvider } from "~/context/ToolContext";
import { YProvider } from "~/context/YContext";
import { CanvasBridgeProvider } from "~/context/CanvasBridgeContext";
import { ViewportProvider } from "~/context/ViewportContext";
import { PresenceProvider } from "~/context/PresenceContext";
import { LayerProvider } from "~/context/LayerContext";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Piece" }, { name: "description", content: "Piece" }];
}

export default function Piece({ params }: Route.ComponentProps) {
  const { id } = params;

  return (
    <YProvider path="/join" name={`${id}`}>
      <CanvasBridgeProvider>
        <ViewportProvider>
          <PresenceProvider>
            <LayerProvider>
              <ToolProvider>
                <div className="flex h-dvh flex-col bg-zinc-900">
                  <TopBar />
                  <div className="min-h-0 flex-1">
                    <DockLayout />
                  </div>
                </div>
              </ToolProvider>
            </LayerProvider>
          </PresenceProvider>
        </ViewportProvider>
      </CanvasBridgeProvider>
    </YProvider>
  );
}

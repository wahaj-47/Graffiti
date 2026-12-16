import type { Route } from "./+types/piece.$id";
import { Canvas } from "~/components/canvas/Canvas";
import { Toolbar } from "~/components/toolbar/Toolbar";
import { DetailsPanel } from "~/components/details/DetailsPanel";
import { LayerPanel } from "~/components/layers/LayerPanel";
import { ChatPanel } from "~/components/chat/ChatPanel";
import { TopBar } from "~/components/topbar/TopBar";
import { PresenceOverlay } from "~/components/presence/PresenceOverlay";
import { ReferenceOverlay } from "~/components/references/ReferenceOverlay";
import { CommentOverlay } from "~/components/comments/CommentOverlay";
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
                <div className="bg-zinc-900">
                  <Toolbar></Toolbar>
                  <DetailsPanel></DetailsPanel>
                  <LayerPanel></LayerPanel>
                  <ChatPanel></ChatPanel>
                  <TopBar></TopBar>
                  <ReferenceOverlay></ReferenceOverlay>
                  <CommentOverlay></CommentOverlay>
                  <PresenceOverlay></PresenceOverlay>
                  <Canvas></Canvas>
                </div>
              </ToolProvider>
            </LayerProvider>
          </PresenceProvider>
        </ViewportProvider>
      </CanvasBridgeProvider>
    </YProvider>
  );
}

import { createContext, useContext, useRef, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from "react";
import { PaintBrush } from "~/engine/tools/";
import type { Tool } from "~/engine/tools/";
import { PaintBrush as PaintBrushDef } from "~/components/tool";
import { resolveToolConfig } from "./toolConfig";
import { useYDoc } from "./YContext";
import { useLayers } from "./LayerContext";
import type { ToolDefinition, ToolRunContext } from "~/types";
import { nextOrder } from "~/engine/schema";

interface Colorable {
  color: string;
}

function isColorable(tool: Tool<any> | null): tool is Tool<any> & Colorable {
  return !!tool && typeof (tool as unknown as Colorable).color === "string";
}

type ToolContextType = {
  tool: Tool<any>;
  setTool: Dispatch<SetStateAction<Tool<any>>>;
  selectTool: (definition: ToolDefinition<any>) => void;
  color: string;
  setColor: (color: string) => void;
  ctx: ToolRunContext;
};

const ToolContext = createContext<ToolContextType | null>(null);

export function ToolProvider({ children }: PropsWithChildren) {
  const doc = useYDoc();
  const layers = useLayers();

  const [color, setColor] = useState<string>(PaintBrushDef.defaultColor);

  const toolRef = useRef<Tool<any> | null>(null);
  const layersRef = useRef(layers);
  layersRef.current = layers;

  // Stable context: tool instances capture `ctx` at construction and keep it forever.
  // Reads go through refs so they always see the current active layer, never a render snapshot.
  const ctxRef = useRef<ToolRunContext | null>(null);
  if (!ctxRef.current) {
    ctxRef.current = {
      getLayerId: () => layersRef.current.activeLayerId,
      nextOrder: () => nextOrder(doc),
      sampleColor: (x, y) => layersRef.current.sampleColor(x, y),
      readInkMask: (width, height) => layersRef.current.readInkMask(width, height),
      setColor: (next) => {
        setColor(next);
        const active = toolRef.current;
        if (isColorable(active)) {
          active.color = next;
        }
      },
    };
  }
  const ctx = ctxRef.current;

  const [tool, setTool] = useState<Tool<any>>(() => {
    const instance = new PaintBrush(doc, resolveToolConfig(PaintBrushDef, color), ctx);
    toolRef.current = instance;
    return instance;
  });

  toolRef.current = tool;

  const selectTool = (definition: ToolDefinition<any>) => {
    setTool(new definition.Engine(doc, resolveToolConfig(definition, color), ctx));
  };

  return (
    <ToolContext.Provider value={{ tool, setTool, selectTool, color, setColor: ctx.setColor, ctx }}>{children}</ToolContext.Provider>
  );
}

export const useTool = () => {
  const context = useContext(ToolContext);
  if (!context) {
    throw new Error("Tool hooks must be used within a ToolProvider");
  }
  return context;
};

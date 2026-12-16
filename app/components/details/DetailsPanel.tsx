import { useTool } from "~/context/ToolContext";
import { useYDoc, useYMap } from "~/context/YContext";
import { registry } from "~/components/tool";
import { layerId, type Preset } from "~/engine/schema";
import type { ToolRunContext } from "~/types";
import type { Doc } from "yjs";
import { getGProps, type GPropertySpecifiers } from "~/engine/decorators/GProperty";
import { Number as NumberInput } from "../property/Number";
import { Color } from "../property/Color";
import { Slider } from "../ui/slider";
import { Separator } from "../ui/separator";
import type { Tool } from "~/engine/tools";
import { useRef, useState, useSyncExternalStore } from "react";
import { GripVertical } from "lucide-react";
import { useDraggable } from "~/hooks/useDraggable";

function Property(props: GPropertySpecifiers<Tool<any>, keyof Tool<any>>) {
  const { tool, setColor } = useTool();
  const { type, label, get, set } = props;
  const value = useSyncExternalStore(tool.subscribe.bind(tool), get);

  switch (type) {
    case "number":
      return <NumberInput key={label} min={0} value={value} onChange={(e) => set(e.target.value)} />;

    case "range":
      return (
        <div key={label} className="flex flex-col gap-1">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>{label}</span>
            <span>{Number(value).toFixed(2)}</span>
          </div>
          <Slider
            min={props.min ?? 0}
            max={props.max ?? 1}
            step={props.step ?? 0.05}
            value={[Number(value)]}
            onValueChange={(values) => set(values[0])}
          />
        </div>
      );

    // Shared-state writer: `setColor` updates the active tool (and the color new tools inherit).
    case "color":
      return <Color key={label} value={value} onChange={(value) => setColor(value)} />;

    default:
      return null;
  }
}

export function DetailsPanel() {
  const { tool } = useTool();
  const properties = getGProps(tool);
  const { transform, listeners } = useDraggable();

  const style = {
    transform: `translate(${transform.x}px, ${transform.y}px)`,
  };

  return (
    <div className="absolute top-2 right-2 space-y-2 bg-zinc-800 p-4 rounded-md" style={style}>
      <div className="flex justify-between">
        <h4>Properties</h4>
        <GripVertical className="cursor-grab" {...listeners} />
      </div>
      <Separator></Separator>
      {properties.map((property, index) => (
        <Property key={index} {...property} />
      ))}
      <Separator></Separator>
      <Presets></Presets>
    </div>
  );
}

/** Named tool configs shared through the Yjs `presets` map. */
function Presets() {
  const doc = useYDoc();
  const presets = useYMap<Preset>("presets", "deep");
  const { tool, setTool, setColor, ctx } = useTool();
  const [name, setName] = useState("");

  const save = () => {
    const id = layerId();
    const config = tool.getConfig();
    doc.transact(() => {
      presets.set(id, { id, name: name.trim() || `${config.id} ${presets.size + 1}`, toolId: config.id, config });
    }, doc.clientID);
    setName("");
  };

  const apply = (preset: Preset) => {
    const definition = registry[preset.toolId as keyof typeof registry];
    if (!definition) return;
    const Engine = definition.Engine as new (doc: Doc, config: Record<string, unknown>, ctx: ToolRunContext) => Tool<any>;
    setTool(new Engine(doc, preset.config, ctx));
    if (typeof preset.config.color === "string") {
      setColor(preset.config.color);
    }
  };

  return (
    <div className="space-y-1">
      <h4 className="text-xs text-zinc-400">Presets</h4>
      {Array.from(presets.values()).map((preset) => (
        <div key={preset.id} className="flex items-center gap-2 text-xs">
          <button className="flex-1 text-left text-zinc-300 hover:text-white" onClick={() => apply(preset)}>
            {preset.name}
          </button>
          <button
            className="text-red-400 hover:text-red-300"
            onClick={() => {
              doc.transact(() => {
                presets.delete(preset.id);
              }, doc.clientID);
            }}
          >
            ✕
          </button>
        </div>
      ))}
      <div className="flex gap-2">
        <input
          className="w-28 rounded bg-zinc-900 px-2 py-1 text-xs text-zinc-200 outline-none"
          value={name}
          placeholder="Preset name"
          onChange={(e) => setName(e.target.value)}
        />
        <button className="text-zinc-300 hover:text-white text-xs" onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}

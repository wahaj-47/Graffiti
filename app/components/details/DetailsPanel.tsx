import { useTool } from "~/context/ToolContext";
import { useYDoc, useYMap } from "~/context/YContext";
import { registry } from "~/components/tool";
import { PaintBrush as PaintBrushDef } from "~/components/tool/PaintBrush";
import { resolveToolConfig } from "~/context/toolConfig";
import { BUILTIN_BRUSHES } from "~/engine/brushes/presets";
import { layerId, type Preset } from "~/engine/schema";
import type { ToolRunContext } from "~/types";
import type { Doc } from "yjs";
import { getGProps, type GPropertySpecifiers } from "~/engine/decorators/GProperty";
import { Number as NumberInput } from "../property/Number";
import { Color } from "../property/Color";
import { Slider } from "../ui/slider";
import { Separator } from "../ui/separator";
import type { Tool } from "~/engine/tools";
import { useState, useSyncExternalStore } from "react";

function Property(props: GPropertySpecifiers<Tool<any>, keyof Tool<any>>) {
  const { tool, setColor } = useTool();
  const { type, label, get, set } = props;
  const value = useSyncExternalStore(tool.subscribe.bind(tool), get);

  switch (type) {
    case "number":
      return (
        <div key={label} className="flex flex-col gap-1">
          <div className="text-xs text-zinc-400">{label}</div>
          <NumberInput
            min={0}
            value={value}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isNaN(n)) set(Math.max(0, n));
            }}
          />
        </div>
      );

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
      return (
        <div key={label} className="flex flex-col gap-1">
          <div className="text-xs text-zinc-400">{label}</div>
          <Color value={value} onChange={(value) => setColor(value)} />
        </div>
      );

    default:
      return null;
  }
}

export function DetailsPanel() {
  const { tool } = useTool();
  const properties = getGProps(tool);

  return (
    <div className="space-y-2 p-3">
      {properties.map((property, index) => (
        <Property key={index} {...property} />
      ))}
      <Separator></Separator>
      <Brushes></Brushes>
    </div>
  );
}

function Swatch({
  radius,
  opacity,
  color,
  texture,
}: {
  radius: number;
  opacity: number;
  color: string;
  texture?: "round" | "chalk" | "spray";
}) {
  const size = Math.max(6, Math.min(24, Number(radius) || 10));
  const spray = texture === "spray";
  const chalk = texture === "chalk";
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: spray ? "transparent" : color,
        opacity: chalk ? opacity * 0.7 : opacity,
        ...(spray && {
          backgroundImage: `radial-gradient(circle, ${color} 1px, transparent 1.5px)`,
          backgroundSize: "4px 4px",
        }),
        ...(chalk && {
          backgroundImage: "radial-gradient(circle, rgba(0,0,0,0.35) 30%, transparent 31%)",
          backgroundSize: "5px 5px",
        }),
      }}
    />
  );
}

/** Built-in gallery plus user-saved configs shared through the Yjs `presets` map. */
function Brushes() {
  const doc = useYDoc();
  const presets = useYMap<Preset>("presets", "deep");
  const { tool, setTool, setColor, color, ctx } = useTool();
  const [name, setName] = useState("");

  const save = () => {
    const id = layerId();
    const config = { ...tool.getConfig() };
    doc.transact(() => {
      presets.set(id, { id, name: name.trim() || `${config.id} ${presets.size + 1}`, toolId: config.id, config });
    }, doc.clientID);
    setName("");
  };

  const apply = (preset: Preset) => {
    const definition = registry[preset.toolId as keyof typeof registry];
    if (!definition) return;
    const Engine = definition.Engine as new (
      doc: Doc,
      config: Record<string, unknown>,
      ctx: ToolRunContext,
    ) => Tool<any>;
    setTool(new Engine(doc, { ...preset.config }, ctx));
    if (typeof preset.config.color === "string") {
      setColor(preset.config.color);
    }
  };

  return (
    <div className="space-y-1">
      <h4 className="text-xs text-zinc-400">Brushes</h4>
      <div className="flex flex-wrap gap-2">
        {BUILTIN_BRUSHES.map((brush) => (
          <button
            key={brush.id}
            className="flex flex-col items-center gap-1 text-xs text-zinc-400 hover:text-white"
            onClick={() =>
              setTool(
                new PaintBrushDef.Engine(
                  doc,
                  {
                    ...resolveToolConfig(PaintBrushDef, color),
                    radius: brush.radius,
                    opacity: brush.opacity,
                    smoothing: brush.smoothing,
                    brushTexture: brush.brushTexture,
                  },
                  ctx,
                ),
              )
            }
          >
            <Swatch radius={brush.radius} opacity={brush.opacity} color={color} texture={brush.brushTexture} />
            {brush.name}
          </button>
        ))}
      </div>
      <Separator></Separator>
      {Array.from(presets.values()).map((preset) => (
        <div key={preset.id} className="flex items-center gap-2 text-xs">
          <Swatch
            radius={Number(preset.config.radius) || 10}
            opacity={Number(preset.config.opacity) || 1}
            color={String(preset.config.color ?? "#ffffff")}
            texture={
              preset.config.brushTexture === "chalk" || preset.config.brushTexture === "spray"
                ? preset.config.brushTexture
                : undefined
            }
          />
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

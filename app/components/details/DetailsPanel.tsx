import { useTool } from "~/context/ToolContext";
import { useYDoc, useYMap } from "~/context/YContext";
import { registry } from "~/components/tool";
import { PaintBrush as PaintBrushDef } from "~/components/tool/PaintBrush";
import { resolveToolConfig } from "~/context/toolConfig";
import { BUILTIN_BRUSHES } from "~/engine/brushes/presets";
import {
  getStampDataUrl,
  loadStampTexture,
  preloadStamps,
  removeStamp,
  saveStamp,
} from "~/engine/brushes/stamps";
import { layerId, type Preset } from "~/engine/schema";
import { recentColors, subscribeColors } from "~/engine/brushes/colorHistory";
import type { ToolRunContext } from "~/types";
import type { Doc } from "yjs";
import { getGProps, type GPropertySpecifiers } from "~/engine/decorators/GProperty";
import { Number as NumberInput } from "../property/Number";
import { Color } from "../property/Color";
import { Slider } from "../ui/slider";
import { Separator } from "../ui/separator";
import type { Tool } from "~/engine/tools";
import { type ChangeEvent, useEffect, useState, useSyncExternalStore } from "react";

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
      <ColorSwatches></ColorSwatches>
      <Separator></Separator>
      <Brushes></Brushes>
    </div>
  );
}

/** Local per-browser history of committed stroke colors; clicking one sets the tool color. */
function ColorSwatches() {
  const { setColor } = useTool();
  // Snapshot is the joined list: a stable string avoids infinite re-render loops.
  const joined = useSyncExternalStore(subscribeColors, () => recentColors().join(","));
  if (!joined) return null;

  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-1 text-xs text-zinc-400">Recent</span>
      {joined.split(",").map((color) => (
        <button
          key={color}
          title={color}
          onClick={() => setColor(color)}
          className="h-4 w-4 rounded-sm border border-zinc-700 hover:border-zinc-400"
          style={{ backgroundColor: color }}
        />
      ))}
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
  texture?: "round" | "chalk" | "spray" | "stamp";
}) {
  const size = Math.max(6, Math.min(24, Number(radius) || 10));
  const spray = texture === "spray";
  const chalk = texture === "chalk";
  const stamp = texture === "stamp";
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: spray ? "transparent" : color,
        opacity: chalk ? opacity * 0.7 : opacity,
        ...(stamp && { borderRadius: 3 }),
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

/** Imported PNG brush tips, stored in the synced Yjs `stamps` map (visible to all collaborators). */
function StampBrushes() {
  const doc = useYDoc();
  const { setTool, color, ctx } = useTool();
  const stamps = useYMap<string>("stamps", "deep");
  const ids = Array.from(stamps.keys());
  const idsKey = ids.join(",");

  // Warm the texture cache for stored stamps so committed strokes paint after a reload,
  // and decode any stamp a collaborator just added. YMap identity is stable, so key on
  // the id list to re-run when the map contents change.
  useEffect(() => {
    void preloadStamps(doc);
    for (const id of idsKey ? idsKey.split(",") : []) void loadStampTexture(doc, id);
  }, [doc, idsKey]);

  const onUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow re-uploading the same file
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const id = layerId();
      saveStamp(doc, id, String(reader.result ?? ""));
      void loadStampTexture(doc, id); // decode + cache now so the brush paints immediately
    };
    reader.readAsDataURL(file);
  };

  const select = (id: string) => {
    setTool(
      new PaintBrushDef.Engine(
        doc,
        { ...resolveToolConfig(PaintBrushDef, color), brushTexture: "stamp", stampId: id },
        ctx,
      ),
    );
  };

  const remove = (id: string) => {
    removeStamp(doc, id);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <h4 className="text-xs text-zinc-400">Stamps</h4>
        <label className="cursor-pointer text-xs text-zinc-300 hover:text-white">
          Import PNG
          <input type="file" accept="image/png" onChange={onUpload} className="hidden" />
        </label>
      </div>
      {ids.length === 0 ? (
        <p className="text-xs text-zinc-500">No imported stamps yet.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {ids.map((id) => (
            <div key={id} className="flex items-center gap-1">
              <button onClick={() => select(id)} title="Use this stamp">
                <img
                  src={getStampDataUrl(doc, id) ?? undefined}
                  alt="brush tip"
                  className="h-8 w-8 rounded bg-zinc-900 object-contain"
                />
              </button>
              <button
                onClick={() => remove(id)}
                title="Delete stamp"
                className="text-xs text-red-400 hover:text-red-300"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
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
      <StampBrushes />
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

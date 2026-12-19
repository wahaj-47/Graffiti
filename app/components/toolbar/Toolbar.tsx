import { useKeyPress } from "~/hooks/useKeys";
import type { ToolConfig, ToolDefinition } from "~/types";
import { PaintBrush, PixelPencil, Eraser, Line, Rect, Ellipse, Eyedropper, Fill, Rotate } from "../tool";
import { Toggle } from "../ui/toggle";
import { useTool } from "~/context/ToolContext";

export function Toolbar() {
  return (
    <div className="flex h-full flex-col items-center gap-1 p-1">
      <ToolButton tool={PaintBrush}></ToolButton>
      <ToolButton tool={Eraser}></ToolButton>
      <ToolButton tool={Fill}></ToolButton>
      <ToolButton tool={Line}></ToolButton>
      <ToolButton tool={Rect}></ToolButton>
      <ToolButton tool={Ellipse}></ToolButton>
      <ToolButton tool={PixelPencil}></ToolButton>
      <ToolButton tool={Eyedropper}></ToolButton>
      <ToolButton tool={Rotate}></ToolButton>
    </div>
  );
}

type ToolButtonProps<T extends ToolConfig> = {
  tool: ToolDefinition<T>;
};

function ToolButton<T extends ToolConfig>({ tool }: ToolButtonProps<T>) {
  const { tool: activeTool, selectTool } = useTool();

  const onPressed = () => {
    // Repeat keydowns must not re-select a fresh instance mid-drag; hold-R anchoring depends on instance continuity.
    if (tool.id === activeTool.id) return;
    selectTool(tool);
  };

  useKeyPress([tool.shortcut], onPressed);

  return (
    <Toggle
      pressed={tool.id == activeTool.id}
      onPressedChange={onPressed}
      value={tool.id}
      title={`${tool.name} (${tool.shortcut.toUpperCase()})`}
      aria-label={`Toggle ${tool.name} tool`}
      className="m-1 text-muted data-[state=on]:text-primary"
    >
      <tool.Icon></tool.Icon>
    </Toggle>
  );
}

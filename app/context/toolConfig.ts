import type { ToolConfig, ToolDefinition } from "~/types";

/** Merges a tool definition's defaults with the app-wide color selection. */
export function resolveToolConfig<T extends ToolConfig>(definition: ToolDefinition<T>, color: string): Omit<T, "id"> {
  return { ...definition.defaultConfig, color } as Omit<T, "id">;
}
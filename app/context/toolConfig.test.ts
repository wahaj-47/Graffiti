import { describe, expect, it } from "vitest";
import { registry } from "~/components/tool";
import { resolveToolConfig } from "~/context/toolConfig";
import type { ToolConfig, ToolDefinition } from "~/types";

const definitions: ToolDefinition<ToolConfig>[] = Object.values(registry) as ToolDefinition<ToolConfig>[];

describe("resolveToolConfig", () => {
  it("uses the shared color instead of the definition's stale default", () => {
    const definition = registry["line-tool"];
    const config = resolveToolConfig(definition, "#ff0000");
    expect(config.color).toBe("#ff0000");
  });

  it("keeps every non-color default for each registered tool definition", () => {
    for (const definition of definitions) {
      const config = resolveToolConfig(definition, "#ff0000") as Record<string, unknown>;
      for (const [key, value] of Object.entries(definition.defaultConfig)) {
        if (key === "color") continue;
        expect(config[key], `${definition.id}.${key}`).toBe(value);
      }
    }
  });
});
import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";
import type { Graphics } from "pixi.js";
import type { Doc } from "yjs";
import type { Tool } from "./engine/tools/Tool";
import type { Instruction } from "./engine/schema";

export type Listener = () => void;

export interface ToolConfig {
  id: string;
}

/** View-only (never synced, never undoable) controls a tool may need from the canvas. */
export interface ViewHooks {
  getRotation(): number;
  setRotation(radians: number): void;
  getCenter(): { x: number; y: number };
}

/** Services the engine needs from the app: active layer, stroke ordering, pixel sampling. */
export interface ToolRunContext {
  getLayerId(): string;
  nextOrder(): number;
  sampleColor(x: number, y: number): string | null;
  setColor(color: string): void;
  /**
   * The active layer's rendered pixels as a 0/1 ink barrier mask (1 = ink), or `null`
   * when no renderer is available (headless tests, SSR, a not-yet-mounted canvas).
   * Tools that need pixels must fall back to stroke geometry when this returns null;
   * this keeps `app/engine/` free of Pixi and DOM imports.
   */
  readInkMask?(width: number, height: number): Uint8Array | null;
  /**
   * Viewport controls, set by the canvas after mount; absent headless/SSR.
   * Tools that need them must no-op when missing.
   */
  view?: ViewHooks;
}

export interface ToolDefinition<T extends ToolConfig> {
  id: T["id"];
  name: string;
  defaultConfig: Omit<T, "id">;
  shortcut: string;
  Icon: ComponentType<LucideProps>;
  Engine: new (doc: Doc, config: Omit<T, "id">, ctx: ToolRunContext) => Tool<T>;
  paint: (g: Graphics, instructions: Instruction[], config: T, strokeId?: string) => void;
  /** Canvas cursor for this tool: a CSS cursor keyword, or "ring" for a
   *  pointer-following ring sized to the brush's rendered width. */
  cursor?: string;
  /** Optional per-stroke fragment filter (e.g. brush grain). Returns null when the
   *  stroke has no texture, so legacy/smooth strokes are unaffected. `instructions`
   *  carries the stroke geometry for textures that need it (chalk drag direction).
   *  Callers that apply the filter must destroy() it once the stroke stops using it. */
  shader?: ShaderHook;
}

export type ShaderHook = (
  config: Record<string, unknown>,
  strokeId: string,
  instructions?: Instruction[],
) => import("pixi.js").Filter | null;

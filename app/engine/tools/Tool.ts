import type { FederatedPointerEvent } from "pixi.js";
import { Array, type Doc } from "yjs";
import type { Listener, ToolConfig, ToolRunContext } from "~/types";
import type { Instruction, StrokeRecord } from "~/engine/schema";
import { strokeKey } from "~/engine/schema";

export abstract class Tool<T extends ToolConfig> {
  abstract readonly id: T["id"];
  protected config: T;
  protected doc: Doc;
  protected ctx: ToolRunContext;
  protected strokeId: string | null = null;
  protected stroke: Array<Instruction> | null = null;
  private listeners: Set<Listener>;

  static isPointerOver: boolean;
  static isPointerDown: boolean;

  constructor(doc: Doc, config: Omit<T, "id">, ctx: ToolRunContext) {
    this.doc = doc;
    this.ctx = ctx;
    this.config = config as T;
    this.listeners = new Set();
  }

  subscribe(fn: Listener): () => boolean {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  protected broadcast(): void {
    this.listeners.forEach((fn) => fn());
  }

  getConfig(): T {
    this.config.id = this.id;
    return this.config;
  }

  setConfig(config: T): void {
    Object.assign(this.config, config);
  }

  /** Registers an in-progress stroke (`done: false`) on the active layer. */
  protected beginTransaction(): void {
    const strokes = this.doc.getMap<StrokeRecord>("strokes");
    const id = `${this.doc.clientID}-${Math.random().toString(36).slice(2, 10)}`;

    this.strokeId = id;
    this.stroke = this.doc.getArray<Instruction>(strokeKey(id));

    const record: StrokeRecord = {
      id,
      layerId: this.ctx.getLayerId(),
      order: this.ctx.nextOrder(),
      done: false,
      // Snapshot, not a reference: Yjs stores plain objects by reference, so aliasing the
      // live tool config would let slider edits retroactively rewrite every past stroke.
      config: { ...this.getConfig() } as Record<string, unknown>,
    };

    this.doc.transact(() => {
      strokes.set(id, record);
    }, this.doc.clientID);
  }

  protected transact(instructions: Instruction[]): void {
    const stroke = this.stroke;
    if (!stroke) return;
    this.doc.transact(() => {
      stroke.push(instructions);
    }, this.doc.clientID);
  }

  /** Replaces the single geometry instruction of a shape tool (preview updates in place). */
  protected replaceTransaction(instruction: Instruction): void {
    const stroke = this.stroke;
    if (!stroke) return;
    this.doc.transact(() => {
      stroke.delete(stroke.length - 1, 1);
      stroke.push([instruction]);
    }, this.doc.clientID);
  }

  /** Marks the stroke committed; renderers then raster it onto the layer texture. */
  protected endTransaction(): void {
    const id = this.strokeId;
    this.strokeId = null;
    this.stroke = null;
    if (!id) return;

    const strokes = this.doc.getMap<StrokeRecord>("strokes");
    const record = strokes.get(id);
    if (!record || record.done) return;

    this.doc.transact(() => {
      strokes.set(id, { ...record, done: true });
    }, this.doc.clientID);
  }

  protected getLocalPosition(e: FederatedPointerEvent) {
    // NOTE: pixi's signature is getLocalPosition(container, point?, globalPos?) — the second
    // argument is the OUTPUT point. Passing e.global here made pixi write into (and return)
    // the event's own global point, which pixi overwrites on every subsequent event.
    return e.getLocalPosition(e.target);
  }

  onPointerDown(e: FederatedPointerEvent): void {
    Tool.isPointerDown = true;
  }
  onPointerUp(e: FederatedPointerEvent): void {
    Tool.isPointerDown = false;
  }
  onPointerUpOutside(e: FederatedPointerEvent): void {
    Tool.isPointerDown = false;
  }
  onPointerMove(e: FederatedPointerEvent): void {}
  onPointerOver(e: FederatedPointerEvent): void {
    Tool.isPointerOver = true;
  }
  onPointerOut(e: FederatedPointerEvent): void {
    Tool.isPointerOver = false;
  }
  onPointerEnter(e: FederatedPointerEvent): void {}
  onPointerLeave(e: FederatedPointerEvent): void {}
  onPointerCancel(e: FederatedPointerEvent): void {}
  onPointerTap(e: FederatedPointerEvent): void {}
}

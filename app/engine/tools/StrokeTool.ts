import type { FederatedPointerEvent } from "pixi.js";
import { pressureFor } from "~/engine/brush/geometry";
import { Tool } from "./Tool";
import type { ToolConfig } from "~/types";
import type { Instruction, StrokePoint } from "~/engine/schema";

export interface StrokeToolConfig extends ToolConfig {
  radius: number;
  opacity: number;
  smoothing: number;
}

const FLUSH_INTERVAL_MS = 30;

/**
 * Freehand stroke lifecycle shared by every pen-like tool: begin a stroke on
 * pointer down, emit smoothed points on move, commit on release.
 *
 * Moves are buffered and flushed at most every {@link FLUSH_INTERVAL_MS} so a
 * high-rate pointer doesn't turn every event into a Yjs transaction (and a
 * server broadcast); the buffer is always flushed before a commit.
 *
 * Stabilizer: exponential smoothing toward the raw pointer,
 * `p = prev + (1 - s) * (target - prev)` with `s` from the Smoothing property.
 *
 * Pressure: only the pen varies stroke width; mouse/touch record full pressure.
 */
export abstract class StrokeTool<T extends StrokeToolConfig> extends Tool<T> {
  private last: StrokePoint | null = null;
  private pending: Instruction[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  private scheduleFlush(): void {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, FLUSH_INTERVAL_MS);
  }

  /** Push buffered points now. Runs on the throttle timer and before every commit. */
  private flush(): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.pending.length === 0) return;
    const batch = this.pending;
    this.pending = [];
    this.transact(batch);
  }

  protected endTransaction(): void {
    this.flush();
    super.endTransaction();
  }

  protected beginStroke(e: FederatedPointerEvent): void {
    this.beginTransaction();
    const { x, y } = this.getLocalPosition(e);
    const p = pressureFor(e.pointerType, e.pressure);
    this.last = { x, y, p };
    this.transact([{ a: "p", x, y, p }]);
  }

  onPointerDown(e: FederatedPointerEvent): void {
    super.onPointerDown(e);
    this.beginStroke(e);
  }

  onPointerMove(e: FederatedPointerEvent): void {
    if (!Tool.isPointerDown || !Tool.isPointerOver) return;

    const target = this.getLocalPosition(e);
    const p = pressureFor(e.pointerType, e.pressure);

    const last = this.last;
    if (!last) {
      this.last = { x: target.x, y: target.y, p };
      this.pending.push({ a: "p", x: target.x, y: target.y, p });
      this.scheduleFlush();
      return;
    }

    const dx = target.x - last.x;
    const dy = target.y - last.y;
    if (dx * dx + dy * dy < 1) return;

    const s = this.config.smoothing ?? 0;
    const x = last.x + (1 - s) * dx;
    const y = last.y + (1 - s) * dy;

    this.last = { x, y, p };
    this.pending.push({ a: "p", x, y, p });
    this.scheduleFlush();
  }

  onPointerUp(e: FederatedPointerEvent): void {
    super.onPointerUp(e);
    this.endTransaction();
    this.last = null;
  }

  onPointerUpOutside(e: FederatedPointerEvent): void {
    super.onPointerUpOutside(e);
    this.endTransaction();
    this.last = null;
  }

  onPointerLeave(e: FederatedPointerEvent): void {
    super.onPointerLeave(e);
    if (Tool.isPointerDown) {
      this.endTransaction();
      this.last = null;
    }
  }

  onPointerEnter(e: FederatedPointerEvent): void {
    super.onPointerEnter(e);
    if (Tool.isPointerDown) {
      this.last = null;
      this.beginStroke(e);
    }
  }

  onPointerCancel(e: FederatedPointerEvent): void {
    super.onPointerCancel(e);
    this.endTransaction();
    this.last = null;
  }

  onPointerTap(e: FederatedPointerEvent): void {
    super.onPointerTap(e);
    const { x, y } = this.getLocalPosition(e);
    const p = pressureFor(e.pointerType, e.pressure);
    const instruction: Instruction = { a: "p", x, y, p };
    this.transact([instruction]);
    this.endTransaction();
  }
}

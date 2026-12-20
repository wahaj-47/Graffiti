import { describe, expect, it, vi } from "vitest";
import { assertDatabaseConnected, isOversized, storePiece } from "./persistence";

describe("storePiece", () => {
  it("stores oversized states instead of refusing them", async () => {
    const write = vi.fn();
    const queue = new Map<string, Promise<unknown>>();
    await storePiece("piece-1", new Uint8Array(15 * 1024 * 1024), write, queue);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("swallows write failures instead of rejecting", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const queue = new Map<string, Promise<unknown>>();

    await expect(
      storePiece("piece-1", new Uint8Array(10), () => Promise.reject(new Error("db down")), queue),
    ).resolves.toBeUndefined();

    expect(queue.size).toBe(0);
    error.mockRestore();
  });

  it("serializes concurrent writes for the same document", async () => {
    const queue = new Map<string, Promise<unknown>>();
    const order: number[] = [];
    const slow = () =>
      new Promise((resolve) =>
        setTimeout(() => {
          order.push(1);
          resolve(undefined);
        }, 30),
      );
    const fast = () => Promise.resolve().then(() => order.push(2));

    await Promise.all([
      storePiece("piece-1", new Uint8Array(1), slow, queue),
      storePiece("piece-1", new Uint8Array(1), fast, queue),
    ]);

    expect(order).toEqual([1, 2]);
  });
});

describe("isOversized", () => {
  it("is false at exactly the limit and true above it", () => {
    expect(isOversized(new Uint8Array(14 * 1024 * 1024))).toBe(false);
    expect(isOversized(new Uint8Array(14 * 1024 * 1024 + 1))).toBe(true);
  });
});

describe("assertDatabaseConnected", () => {
  it("throws when the connection is not open", () => {
    expect(() => assertDatabaseConnected({ readyState: 0 })).toThrow("Database not connected");
    expect(() => assertDatabaseConnected({ readyState: 1 })).not.toThrow();
  });
});

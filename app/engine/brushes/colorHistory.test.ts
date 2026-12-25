import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recentColors, recordColor, subscribeColors } from "./colorHistory";

const KEY = "graffiti:recent-colors";

function mockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
}

beforeEach(() => {
  vi.stubGlobal("localStorage", mockStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("colorHistory", () => {
  it("records colors most-recent-first, deduped", () => {
    recordColor("#ff0000");
    recordColor("#00ff00");
    recordColor("#ff0000");
    expect(recentColors()).toEqual(["#ff0000", "#00ff00"]);
  });

  it("caps the history at 12 entries", () => {
    for (let i = 0; i < 15; i++) recordColor(`#${i.toString().padStart(6, "0")}`);
    const colors = recentColors();
    expect(colors).toHaveLength(12);
    expect(colors[0]).toBe("#000014");
  });

  it("rejects anything that is not a 6-digit hex", () => {
    recordColor("red");
    recordColor("#fff");
    recordColor("#ff00000");
    expect(recentColors()).toEqual([]);
  });

  it("tolerates corrupt storage", () => {
    localStorage.setItem(KEY, "{not json");
    expect(recentColors()).toEqual([]);
    recordColor("#123456");
    expect(recentColors()).toEqual(["#123456"]);
  });

  it("notifies subscribers on record and stops after unsubscribe", () => {
    const fn = vi.fn();
    const unsubscribe = subscribeColors(fn);
    recordColor("#abcdef");
    expect(fn).toHaveBeenCalledTimes(1);
    unsubscribe();
    recordColor("#111111");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("is a no-op without localStorage (SSR/node)", () => {
    vi.unstubAllGlobals();
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(() => recordColor("#abcdef")).not.toThrow();
    expect(recentColors()).toEqual([]);
  });
});
/**
 * Local (per-browser) history of recently used stroke colors.
 *
 * Deliberately NOT synced through Yjs: color history is a UI convenience, not
 * document state, so it stays in localStorage and never grows the shared doc.
 * Headless-safe: every entry point no-ops when `localStorage` is unavailable
 * (SSR, node tests), so callers never need `canUseDOM` guards.
 */

const KEY = "graffiti:recent-colors";
const MAX = 12;
const HEX = /^#[0-9a-fA-F]{6}$/;

let listeners: (() => void)[] = [];

function store(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // some environments throw on access (privacy mode, sandboxes)
  }
}

/** Recently used colors, most recent first, deduped, capped at MAX. */
export function recentColors(): string[] {
  const s = store();
  if (!s) return [];
  try {
    const parsed: unknown = JSON.parse(s.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === "string" && HEX.test(c)).slice(0, MAX);
  } catch {
    return []; // corrupt payload: treat as empty rather than crash the panel
  }
}

/** Record a committed stroke's color; most recent first, deduped, capped. */
export function recordColor(hex: string): void {
  if (!HEX.test(hex)) return;
  const s = store();
  if (!s) return;
  const value = hex.toLowerCase();
  const next = [value, ...recentColors().filter((c) => c !== value)].slice(0, MAX);
  s.setItem(KEY, JSON.stringify(next));
  listeners.slice().forEach((fn) => fn());
}

/** Subscribe to history changes (for React `useSyncExternalStore`). Returns an unsubscribe. */
export function subscribeColors(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}
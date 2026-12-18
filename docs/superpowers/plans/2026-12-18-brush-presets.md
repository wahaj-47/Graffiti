# Brush Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A built-in gallery of six named PaintBrush presets plus the existing save-your-own flow, unified into one "Brushes" section in the DetailsPanel.

**Architecture:** Built-in brushes are static, color-agnostic configs defined in one engine file (`app/engine/brushes/presets.ts`); user presets stay in the existing shared Yjs `presets` map with unchanged save/apply/delete semantics. Clicking any brush applies it: built-ins construct a fresh `PaintBrush` from registry defaults + the brush params + the current shared color; user presets keep their current apply path.

**Tech Stack:** React 19 + `@pixi/react` (UI), Yjs (sync), Vitest node-environment unit tests (`app/**/*.test.ts`), TypeScript strict.

**Spec:** `docs/superpowers/specs/2026-12-18-brush-presets-design.md`

## Global Constraints

- `app/engine/` must stay free of React/DOM imports.
- Strict TS with `verbatimModuleSyntax`: `import type` for type-only imports.
- Prettier printWidth 120; no new dependencies.
- No Yjs document-shape changes; no migration.
- User-preset save/apply/delete behavior is preserved exactly (same `presets` map, same semantics).
- Built-in brush values must respect the engine's property ranges: `radius > 0`, `opacity` in `(0, 1]`, `smoothing` in `[0, 0.9]` (the `@GProperty` max).

## Review Focus

The spec implies these failure modes no unit test covers (UI wiring + cross-tool state). Each is pinned to a task step below:

1. **Applying a built-in while a different tool is active** (e.g. Eraser): expected — the active tool switches to PaintBrush carrying the brush's config and the current color, not an Eraser with brush params. → Task 2, manual smoke step 3.
2. **Extremely small/large radius on a swatch** (1 or 100): expected — swatch stays visible, clamped between 6px and 24px, never zero-size or overflowing the panel. → Task 2, manual smoke step 4.
3. **A user preset saved from a tool whose config lacks a key the tool later gained**: expected — unchanged from today (applied as-is); the spec explicitly scopes default-merging out for user presets. → No test; noted here so a reviewer does not "fix" it.
4. **Duplicate names** between a built-in and a user preset (or two user presets): expected — allowed, names are labels; only ids matter for the map. User ids are random (`layerId()`), so no key collision is possible. → No test; by design.
5. **Saving with an empty name**: expected — falls back to the existing `` `${config.id} ${presets.size + 1}` `` naming. → Task 2 step 2 keeps that line untouched; manual smoke step 5.

---

### Task 1: Built-in brush data (engine)

**Files:**
- Create: `app/engine/brushes/presets.ts`
- Test: `app/engine/brushes/presets.test.ts`

**Interfaces:**
- Consumes: `PaintBrush` definition from `~/components/tool/PaintBrush` (test-only; verified importable in vitest node env — its `defaultConfig` has keys `color`, `radius`, `opacity`, `smoothing`).
- Produces: `interface BuiltInBrush { id: string; name: string; radius: number; opacity: number; smoothing: number }` and `const BUILTIN_BRUSHES: BuiltInBrush[]` (exported from `~/engine/brushes/presets`), consumed by Task 2.

- [ ] **Step 1: Write the failing test**

Create `app/engine/brushes/presets.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { BUILTIN_BRUSHES } from "./presets";
import { PaintBrush } from "~/components/tool/PaintBrush";

const DEFAULT_KEYS = Object.keys(PaintBrush.defaultConfig);

describe("built-in brush presets", () => {
  it("has six named brushes", () => {
    expect(BUILTIN_BRUSHES).toHaveLength(6);
    for (const brush of BUILTIN_BRUSHES) {
      expect(brush.id).toMatch(/^[a-z-]+$/);
      expect(brush.name.length).toBeGreaterThan(0);
    }
  });

  it("has unique ids and names", () => {
    expect(new Set(BUILTIN_BRUSHES.map((b) => b.id)).size).toBe(6);
    expect(new Set(BUILTIN_BRUSHES.map((b) => b.name)).size).toBe(6);
  });

  it("only uses knobs the PaintBrush tool actually has", () => {
    for (const brush of BUILTIN_BRUSHES) {
      for (const key of ["radius", "opacity", "smoothing"]) {
        expect(DEFAULT_KEYS).toContain(key);
        expect(brush).toHaveProperty(key);
      }
      // No extra knobs beyond id/name/params (brushes are color-agnostic).
      expect(Object.keys(brush).sort()).toEqual(["id", "name", "opacity", "radius", "smoothing"]);
    }
  });

  it("keeps every value inside the engine's property ranges", () => {
    for (const brush of BUILTIN_BRUSHES) {
      expect(brush.radius).toBeGreaterThan(0);
      expect(brush.opacity).toBeGreaterThan(0);
      expect(brush.opacity).toBeLessThanOrEqual(1);
      expect(brush.smoothing).toBeGreaterThanOrEqual(0);
      expect(brush.smoothing).toBeLessThanOrEqual(0.9);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/engine/brushes/presets.test.ts`
Expected: FAIL — cannot resolve `./presets` (module does not exist yet).

- [ ] **Step 3: Implement `app/engine/brushes/presets.ts`**

Export the `BuiltInBrush` interface (exact shape in the Interfaces block above) and `BUILTIN_BRUSHES` with exactly these six entries — ids, names, and values are fixed by the spec:

| id | name | radius | opacity | smoothing |
|----|------------|--------|---------|-----------|
| `round` | Round | 10 | 1 | 0.3 |
| `marker` | Marker | 14 | 0.9 | 0.2 |
| `chalk` | Chalk | 8 | 0.4 | 0.6 |
| `flat` | Flat | 12 | 1 | 0.1 |
| `spray` | Spray | 20 | 0.25 | 0.7 |
| `ink` | Ink | 3 | 1 | 0.9 |

No imports, no logic — a plain exported array and interface. (Round mirrors today's PaintBrush defaults deliberately.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/engine/brushes/presets.test.ts`
Expected: 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add app/engine/brushes/presets.ts app/engine/brushes/presets.test.ts
git commit -m "feat(engine): built-in brush preset set"
```

---

### Task 2: Unified "Brushes" section in the DetailsPanel

**Files:**
- Modify: `app/components/details/DetailsPanel.tsx` (the `Presets` function at the bottom of the file and its call site in `DetailsPanel`)

**Interfaces:**
- Consumes: `BUILTIN_BRUSHES: BuiltInBrush[]` from `~/engine/brushes/presets` (Task 1); `PaintBrush` definition (defaultConfig/Engine) from `~/components/tool/PaintBrush`; `resolveToolConfig` from `~/context/toolConfig`; `useTool()` → `{ tool, setTool, setColor, color, ctx }`; `useYMap<Preset>("presets", "deep")`; `useYDoc()`; `registry` from `~/components/tool`; `layerId`, `Preset` from `~/engine/schema`.
- Produces: nothing for later tasks — this is the final surface.

- [ ] **Step 1: Add a `Swatch` helper and wire built-ins into the section**

In `DetailsPanel.tsx`:

1. Rename the `Presets` component to `Brushes` and its heading to `Brushes` (keep the `presets` Yjs map name `"presets"` and every save/apply/delete line of the existing component untouched — spec constraint).
2. Add `color` to the `useTool()` destructure in `Brushes`.
3. Add a local helper above `Brushes`:

```tsx
function Swatch({ radius, opacity, color }: { radius: number; opacity: number; color: string }) {
  const size = Math.max(6, Math.min(24, Number(radius) || 10));
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, backgroundColor: color, opacity }}
    />
  );
}
```

4. Inside `Brushes`, render the built-in row above the user-preset list (still under the heading, separated by a `Separator`):

```tsx
<div className="flex flex-wrap gap-2">
  {BUILTIN_BRUSHES.map((brush) => (
    <button
      key={brush.id}
      className="flex flex-col items-center gap-1 text-xs text-zinc-400 hover:text-white"
      onClick={() =>
        setTool(new PaintBrushDef.Engine(doc, { ...resolveToolConfig(PaintBrushDef, color), ...brush }, ctx))
      }
    >
      <Swatch radius={brush.radius} opacity={brush.opacity} color={color} />
      {brush.name}
    </button>
  ))}
</div>
```

   Import `PaintBrush as PaintBrushDef` from `~/components/tool/PaintBrush` and `resolveToolConfig` from `~/context/toolConfig` (the `Engine` cast the old `apply` used is no longer needed for built-ins — they always construct a `PaintBrush` directly). Note `{ ...resolveToolConfig(PaintBrushDef, color), ...brush }` is typed `Omit<PaintBrushConfig, "id">` because every `BuiltInBrush` key is a PaintBrush config key; if TS complains about the spread, cast the brush param: `{ ...resolveToolConfig(PaintBrushDef, color), ...(brush as object) }`.

5. Give each user-preset row its swatch (config values are `unknown`, so coerce): insert before the name button:

```tsx
<Swatch radius={Number(preset.config.radius) || 10} opacity={Number(preset.config.opacity) || 1} color={String(preset.config.color ?? "#ffffff")} />
```

- [ ] **Step 2: Verify types and tests**

Run: `npm run typecheck && npm test`
Expected: typecheck clean; all suites pass (81 tests + Task 1's 4 = 85).

- [ ] **Step 3: Manual smoke — built-ins apply and switch tools**

Run: `npm run dev`, open `http://localhost:5173`, create a piece.
1. Select the Eraser tool, then click the **Round** brush entry.
   Expected: the tool buttons show Paint Brush as active; the DetailsPanel shows PaintBrush properties (Color/Radius/Opacity/Smoothing).
2. Draw a stroke; then click **Spray** and draw another.
   Expected: second stroke is visibly softer/wider than the first; both keep the color currently shown in the Color property (brush click does not change color).
3. Click a saved user preset (save one first if none exist — Step 5 covers saving).
   Expected: tool/config/color switch as before this change.

- [ ] **Step 4: Manual smoke — swatch clamping and persistence**

1. With any brush selected, resize the browser window narrow.
   Expected: swatches stay 6–24px, wrap to the next line, never overflow the panel.
2. Save a preset with an empty name.
   Expected: it appears named `<tool> N` exactly as before.
3. Open the same piece in a second browser tab; save a preset in tab A.
   Expected: it appears in tab B's Brushes list without reload (existing sync behavior, unchanged).

- [ ] **Step 5: Commit**

```bash
git add app/components/details/DetailsPanel.tsx
git commit -m "feat(ui): unified Brushes section with built-in presets and swatches"
```

---

## Out of scope (do not build)

- Default-merging applied user presets against tool defaults (spec non-goal).
- Brush-tip shapes/texture/spacing/scatter, per-tool brush variants, import/export, rename.
- Checking off the `docs/SMOKE-TEST.md` brush-preset item — that happens only after a real two-tab browser run, which Steps 3–4 above provide; the implementer may check it in a follow-up commit if the smoke passes.
# Smoke Test Plan

Manual regression pass. No test scripts exist (`npm run typecheck` is the only automated gate).
Run this before and after any Yjs/protocol, rendering, or persistence change.

## Setup

1. `.env` with a live `DATABASE_URL`; `npm run dev` → http://localhost:5173.
2. Create a piece from the home page; note the `/piece/:id` URL.
3. Open the same `/piece/:id` in **two browser tabs** (two clients, two identities).

## Round-trip checklist

- [ ] **Draw** (tab A, `b`): stroke appears in tab A and streams live into tab B.
- [ ] **Live stroke**: mid-stroke, tab B sees the in-progress geometry (`done: false` path).
- [ ] **Eraser** (`e`): erases on the active layer only; remote tab shows the erasure; layer
      pixels outside the erased path are untouched.
- [ ] **Undo** (ctrl+z, tab A): only tab A's stroke disappears; tab B catches up; redo restores.
- [ ] **Undo is local**: ctrl+z in tab B does NOT undo tab A's stroke (trackedOrigins = own clientID).
- [ ] **Layers**: add layer, draw on it, toggle visibility/opacity, reorder, delete —
      deletes remove that layer's strokes from both tabs.
- [ ] **Layer blend mode**: set a layer to `multiply`/`screen` in tab A → it composites live in
      tab B (and during drawing); reload keeps the mode; a pre-blend doc still loads as `normal`.
- [ ] **Shapes**: line/rect/ellipse previews update in place, commit on release, appear remotely.
- [ ] **Eyedropper**: samples the composited pixel color from a layer texture.
- [ ] **Presence**: cursors track in tab B with name/color; "N online" count in TopBar.
- [ ] **References**: add image, drag, resize, opacity — mirrored in tab B; persists.
- [ ] **Pan/zoom**: Space-drag pans, wheel zooms; drawing coordinates stay correct after zoom
      (world-space pointer mapping).
- [ ] **Reload persistence**: close both tabs, reopen `/piece/:id` — all strokes, layers,
      references, title restore from Mongo (`yDoc` Buffer).
- [ ] **Legacy migration**: open a piece created before schema v2 (no `meta.schemaVersion`) —
      `ensureSchema` folds `history`/`instructions` into the base layer, and the doc stays
      editable; second load does not duplicate strokes.
- [ ] **Export PNG**: layers composite to a 1920x1080 (meta width/height) PNG download.
- [ ] **Canvas resize** (TopBar “Canvas”): apply W/H in tab A → artboard background and ALL layer
      textures rebuild at the new size in both tabs; existing strokes survive (full re-raster) and
      are clipped when shrinking. Export PNG follows the new size.
- [ ] **Comment pins**: “Comment” button → click canvas (tab A) → pin with initial + color appears
      at the world position in tab B; typing text syncs; pin survives zoom/pan (toScreen); delete
      removes it in both tabs; pin persists across reload.
- [ ] **Brush presets**: save current tool config under a name in tab A → list appears in tab B;
      apply loads the engine + config + color; delete removes. Applying a preset switches the active
      tool (DetailsPanel shows the preset tool’s properties).

## View tools checklist

- [ ] **Rotate tap**: draw with `B`, tap `R` → Rotate selected (toolbar pressed); `H`/`B` still work.
- [ ] **Rotate hold + hitArea**: hold `R`, drag ~45° → canvas rotates; draw a stroke, rotate back →
      stroke is axis-aligned in world space (no baked-in rotation); pointer events reach all four
      screen corners (no dead zones); space-pan still works.
- [ ] **Flip**: press `H` → view mirrors; draw → stroke lands on the visually correct side; press
      `H` again → strokes unmoved.
- [ ] **Pixel Pencil**: press `N`: fast stroke → no gaps; stamps align to a grid; set opacity < 1 →
      no darker seams where stamps overlap.
- [ ] **Rotate + flip combined**: rotate ~30° + `H` together, then pan/zoom → no drift or jump.
- [ ] **Pixel Pencil sync**: two tabs on the same piece: a pixel stroke drawn in tab A appears in
      tab B without reload.

## Shader brush texture checklist

- [ ] **Textured presets**: Chalk and Spray render visibly textured strokes (grain/speckle);
      chalk grain streaks along the drag direction (including while the stroke is still
      being drawn); Round/Marker/Flat/Ink strokes look unchanged (smooth ribbon).
- [ ] **Two-tab grain**: two tabs on the same piece draw the same stroke → identical grain
      (seed derives from the synced stroke id, streak direction from synced geometry),
      not just similar noise.
- [ ] **Canvas resize**: resize the canvas while textured strokes exist → all textured strokes
      re-raster correctly at the new size (no smearing, clipping, or lost grain).
- [ ] **Undo of removal**: undo a stroke removal with textured strokes present → the layer
      rebuilds with the textured strokes intact.
- [ ] **Preset round-trip**: save a preset while Chalk is active, then apply it from another
      client/reload → the applied tool still renders the chalk texture.
- [ ] **Legacy piece compatibility**: open a piece saved before this branch → all strokes render
      exactly as before (no texture, no filters).
- [ ] **Erase over textured strokes**: draw a chalk or spray stroke, then erase over it →
      destination-out erase still works on the re-rastered layer.

## GridFS storage checklist

- [ ] Draw a stroke on a fresh piece, restart the dev server, reload — art persists (field-write path unchanged).
- [ ] Chat is gone: open an old piece that had chat messages — no chat panel, and the piece still loads and draws (cleanup ran).
- [ ] Oversized piece: temporarily set `MAX_STORE_BYTES` to a small value (e.g. `1 * 1024 * 1024`) in `server/persistence.ts`, draw until the piece exceeds it, check the Mongo `ydocs` bucket has the file and the Piece doc has `yDocStorage: "gridfs"` with `yDoc` empty; restart the server and reload the piece in a fresh browser — art renders. Restore the constant.

## Known fragile areas to watch

- `paintStroke` render calls target Pixi 8.13's single-argument `render({ container, target, clear })`.
  If Pixi is upgraded, re-verify erasure + opacity compositing.
- `store` to Mongo is fire-and-forget: reload too quickly after drawing and the last strokes may
  be missing. Test: draw → close tab immediately → reopen within ~2 s.
- Eraser blend is per-layer (destination-out against that layer's texture only).
- `useObserve` reattaches observers per render of the hook owner; if redraw performance degrades,
  profile there first.

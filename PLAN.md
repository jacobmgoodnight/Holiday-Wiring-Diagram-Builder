# Wiring Sketchpad: plan

Working title for the "Christmas Wiring Sketchpad". It serves Halloween and Christmas with the
same tooling, so the code and package are named `wiring-sketchpad`.

**Goal:** get a wiring idea down in under a minute by typing an indented outline or tapping
preset icons, see it as a clean left-to-right power diagram, then use it for load estimates
and install/teardown.

## Architecture

```
            ┌──────────── outline text (plain textarea + gutter overlay) ─────────────┐
 typing ──► │ parseOutline(text) ─► buildDisplay(parsed, previous) ─► Display model   │
            └────────────────────────────────────────────────────────────▲──────────┘
                                                                          │
 tapping ─► diagram actions (pure functions: plugInto, unplug, ...) ─────┘
                                                                          │
            Display model ─► serializeOutline(model) ─► outline text (unchanged lines kept verbatim)
            Display model ─► layout (tidy tree) ─► React Flow diagram + SVG/PNG export
            Display model ─► loads.ts (roll-ups, badges)  ─► Needs-attention view
            Display model ─► Dexie (IndexedDB) + restore points + JSON/CSV export
```

* **The model is the source of truth.** The outline is generated from the model and parsed
  back when edited. Both editors call the same pure functions and push the same undo stack.
* **Pure core, thin UI.** `src/outline/*` (parser, builder, serializer, keyword inference),
  `src/model/*` (types, graph actions, validation) and later `src/loads/*` are framework-free
  TypeScript with unit tests. React only renders and dispatches.
* **Static and offline.** Vite build with `base: './'` so it runs from any Pages path. A small
  hand-written service worker (no plugin dependency) caches the app shell in Phase 1.
* **No backend, no accounts.** IndexedDB via Dexie, JSON export/import for backup.

### Round-trip stability (how "two equal ways in" works)

1. Every node keeps the raw text of the outline line that created it (`src`).
2. The serializer re-parses that raw text; if it still describes the node exactly
   (same port, kind, label, numbers, tags, status), the raw line is emitted verbatim.
   Otherwise it emits a canonical line. So diagram edits only rewrite the lines they touched.
3. When the text changes, a line diff (LCS) against the previous text carries IDs over to
   unchanged and in-place-edited lines. Explicit IDs in the text always win. New lines get
   `max + 1` for their prefix, so inserting a line never renumbers anything.
4. Fields the outline cannot express (notes, photo, storage location, strand details,
   socket count when not in the label, ...) live only in the model and survive text edits.

## Data model (see `src/model/types.ts`)

| Kind | ID prefix | Notes |
|---|---|---|
| outlet | `O` | breaker amps (15 default / 20), GFCI, circuit label, location |
| smartplug | `K` | ports, schedule group; `timer` subtype |
| cord | `C` | length, gauge, colour; `multi-outlet` subtype has taps |
| splitter | `S` | socket count; subtypes `strip`, `stake`, `multi-way` |
| controller | `P` | WLED/ESP32, pixel PSU, Falcon |
| enclosure | `T` | tote; its children are its contents |
| load | `L` | watts/amps, qty, category, strand details |

* `Link` = `{ id, kind: 'power' | 'signal', from, to | null, port?, seq }`.
  `to: null` is an explicit "Unused socket". `seq` keeps outline order stable.
  Signal links (HDMI, VGA, BLE, Wi-Fi, AUX, DMX, data) are dashed and excluded from load math.
* `Comment` lines (`# ...`) are kept in place; a depth-0 `#` line is a section heading and the
  first one is the display title.
* Status: `planned | installed | verified`. Flags: `new`, `retired`. Free tags.
* A power output feeding more than one child, or an item with two power parents, is a
  **warning**, never blocked. Layout positions never change links.

## Outline grammar (Phase 0, implemented)

```
[indent][port:] [~TYPE ] [ID] text tokens...
```

* Two spaces per level; tabs become two spaces. Odd indentation and jumps of more than one
  level are warnings and are repaired (attached to the nearest sensible parent), never dropped.
* `port:` prefixes: numbers, `left`, `right`, `top`, `bottom`, `middle`, `tap`, `end`, `a`–`d`.
  Unprefixed children get the lowest unused number. `tap` may repeat (multi-outlet cords);
  any other repeated port is a warning.
* `Unused socket` (or `unused`) on a line records an empty socket, not a node.
* Tokens anywhere: `@15A`/`@20A` breaker, `GFCI`, `10ft` / `~5ft` (approx) length,
  `x2` quantity, `300W` and `2.5A` (line totals, see decision D1), `[tag]` in brackets.
  `12-ft Skelly` style hyphenated sizes stay part of the name.
* `[kind]` override (`[cord]`, `[load]`, `[tote]`, ...), `[installed]`/`[verified]` status,
  `[new]`/`[retired]` flags, `[spotlight]` style load category; anything else is a tag.
* Kind inference order: explicit `[kind]` → ID prefix → keywords → depth 0 means outlet
  (unless a load keyword matched) → load.
* **Signal links:** a leading `~TYPE` or a trailing `(signal)`. If the text names exactly one
  existing power-tree item (or gives its ID), the line is a reference to that item, not a new
  one; otherwise it creates a new signal-only item. Wiring itself is never inferred.

## Phases

| # | Scope | Done when |
|---|---|---|
| 0 ✅ | Scaffold, CI, Pages workflow, model types, parser/builder/serializer, tests | Halloween fixture parses to the expected node and link counts and round-trips byte-for-byte |
| 1 ✅ | Live split view (stacked on phone), tree layout, outlet clusters, kind colours, socket labels, PNG/SVG export, inline error gutter, IndexedDB autosave, offline shell | Fixture renders recognisably like the Halloween diagram |
| 2 ✅ | "+" on nodes/sockets, icon picker (Recent/Favorites/search), node panel, drag to re-plug, two-way sync, undo/redo (50+) | O02 branch rebuilt with taps only in < 1 min at phone size (Playwright) |
| 3 ⏸ | *Deferred at your request (not focusing on watts/load).* Load roll-ups, 80 % circuit badges, shared circuits, rating warnings, pixel helper, Needs-attention view | Fixture + Christmas fixture show correct estimates |
| 4 ✅ | Field mode checklist, statuses, restore points, copy-from-last-year, tags, new-this-year | |
| 5 ✅ | Custom presets, equipment library autocomplete, label sheet, JSON/CSV, storage locations | |
| 6 ✅ | Photo overlay (seam: per-node `position` map keyed by view id) | |

## Decisions made (tell me if any are wrong)

* **D1. Watts and amps on a line are the line total**, including `x2`. Typing "this run
  draws 300W" is faster than per-item maths. Presets in Phase 2 multiply per-item watts by
  quantity when they fill this in.
* **D2. Top-level lines are outlets** unless a load keyword says otherwise (so
  `Garage window` → outlet, `Inflatable snowman` at the top → unplugged load).
* **D3. Loads get `L` IDs** internally. They are not written into the outline unless you
  type one, matching your diagrams.
* **D4. New IDs are max + 1 per prefix**, not "fill the gap", so a gap (e.g. S05) that is a
  real physical splitter elsewhere is never reused by accident.
* **D5. Signal references by unique name** (`~BLE 6.5-ft Ultra Skelly` links to the existing
  Skelly). Two `~HDMI Dukane 8120WIA` lines stay two projectors because neither is in the power tree.
* **D6. No PWA plugin.** A ~40-line service worker instead of adding `vite-plugin-pwa`.
* **D7. `@types/node`** added as a dev dependency (types only) for the Vite config and for
  tests that read fixture files.
* **D8. No dagre.** It reordered sibling sockets to reduce crossings, so socket 1 could land
  below socket 3. A power tree needs no crossing minimisation: a ~40-line tidy-tree layout
  keeps outline order exactly and is deterministic. Dependency removed.
* **D9. Phones open one outlet at a time; desktops open Overall.** Fit never zooms below
  0.9, so text stays readable; you pan instead of squinting. When the view is too tall it
  opens on the outlet.
* **D10. Export is drawn from the layout**, not screenshotted, so SVG/PNG need no extra
  library and always look the same (light, print-friendly, with the planning note).
* **D11. Crash-recovery copy.** Each edit is also written synchronously to localStorage
  until IndexedDB confirms the save, because a tab closed right after typing can cut off an
  IndexedDB write.

## Phase 1 status

Works: live outline → diagram (both fixtures), one cluster per outlet, kind colours,
socket labels, unused sockets drawn, signal links dashed (including across outlets),
Overall / one-outlet views, tap an item ↔ outline line highlight, inline line markers for
warnings and errors, Tab/Shift+Tab indent, multiple displays saved in IndexedDB, SVG/PNG
export, light/dark/auto theme, offline after first load, installable on iPhone home screen.
Not yet: Needs-attention view (Phase 3), print-friendly PDF (use the browser's print of the
SVG for now; a print stylesheet comes with the label sheet in Phase 5), dragging items.

## Risks

* **Round-trip drift.** Mitigated by raw-line preservation and a property test that
  canonical output re-parses to the same fields.
* **Keyword inference surprises** (e.g. "LED strip" vs "power strip"). Inference only picks
  a *kind*; `[kind]` always overrides, and the node panel shows what was inferred.
* **Phone text editing.** A plain textarea is the most reliable on iOS; a line-number gutter
  and error markers are overlaid rather than using a heavy editor component.
* **Layout of wide displays.** Outlet clusters stacked vertically, one cluster per outlet,
  with "One outlet" view for phone readability.
* **Estimates read as certainty.** Every number carries `entered` vs `estimate` provenance
  and the app shows a planning-aid disclaimer.

## Phase 2 status

Works: "+" on every item and every unused socket opens the icon picker (Recent,
Favourites, search, Enter picks the first match); one tap adds the item already plugged
into that socket, with no form first. The details panel opens alongside (name, kind,
qty, watts with an estimate flag, length, sockets, breaker/GFCI, status, new-this-year,
tags, notes) and writes only the edited outline line. Move… then tap a target re-plugs
(phones); on desktop, drag an item onto a socket or item, or drag a preset from the
palette. Unplug, Delete, and Delete with everything below. Loops are refused with a
message; a taken socket is a warning, not a block. Undo/redo (100 steps) covers typing and
diagram edits together (Ctrl/Cmd+Z, Shift+Z, toolbar, and Undo on every toast).

Acceptance: Playwright rebuilds the O02 branch at iPhone 13 size with **20 taps and 2
pans** (~25 gestures; well under a minute by hand), and checks the resulting outline exactly.

Decisions:

* **D12. Touch uses Move… instead of drag.** On a phone almost every touch on the canvas
  starts on an item, so drag-to-re-plug would turn ordinary panning into accidental
  rewiring. Desktop (fine pointer) gets real drag with a highlighted drop target.
* **D13. Emoji icons** for presets: zero assets, readable on iPhone, easy to replace with
  drawn icons later.
* **D14. Preset watts are written as estimates (`~40W`)** in the outline, so the text
  itself shows which numbers were entered and which were guessed.
* **D15. Edits made while another display is opening are dropped** (the outline is
  read-only for that moment), so text can never land in the wrong display.

Not yet: "Save as preset" and the equipment library (Phase 5), restore points (Phase 4),
adding signal links from the diagram (type them in the outline for now).

## Phase 3: deferred

You asked not to focus on watts or load, so load roll-ups, circuit badges and rating
warnings are not being built. Watt estimates were also removed from the presets and the
picker; a watts field remains (optional, under "More details") and `300W` in the outline
still parses, but nothing is ever guessed or totalled.

## Phase 4 status

Works:

* **Checklist (field mode)**: Plan / Checklist toggle. Install runs outlet by outlet from
  the wall outwards; Teardown runs each outlet back to the wall and shows each item's
  storage spot. Ticking sets status (install) or packed (teardown) on the same model the
  diagram uses, and writes `[installed]` / `[verified]` into the outline. Hide done,
  per-outlet progress, "Show on diagram" for any row, Clear packed.
* **Copy for next year** (⋯ menu): same items, IDs and wiring; every status planned; new
  and packed cleared; notes and storage kept; year bumped in the title. Items added to the
  copy are marked new automatically. **Changes since last year** lists added, re-plugged,
  renamed and removed items by ID.
* **Restore points** (⋯ menu): automatic (first edit after opening, then at most every
  10 minutes; newest 20 kept) and manual (kept). Restoring saves the current state first
  and is undoable. Stored only on this device.
* **Tag filter**: fades every item without the chosen tag.

Decisions:

* **D16. Removing an item keeps its neighbours' socket numbers.** Deleting socket 2's item
  used to renumber socket 3 to 2 in the outline. Later siblings now get their number
  written (`3: Fog machine`), so nothing appears to move that did not.
* **D17. "+ Plug something in" without a socket fills the first written "Unused socket"**
  before adding a new one, so a 3-way stake never grows a fourth socket by accident.
* **D18. Copies keep retired items** (grey, struck through) rather than deleting them, since
  deleting would change wiring. Delete them yourself when they are gone.
* **D19. Packed and storage spot are model-only** (not written into the outline): they are
  seasonal field state, not part of the plan you type.

## Phase 5 status

Works:

* **Save as preset** (item panel): kind, name, length, colour and socket count, never
  connections or status. Your presets appear first in the picker ("My presets", removable),
  in the desktop palette, and as **outline autocomplete**: type two or more letters on a
  line and tap a suggestion to fill it in (indentation and socket prefix are kept).
* **Cord and plug labels** (⋯ menu), in your style: `C02: K01-left → S02`. Options: also
  lights and props, both ends of each cord (`C02 plug → K01-left`, `C02 end → S02`),
  storage spot. Formats: plain paper small (≈2 × 0.75 in) or large (≈3.5 × 1.25 in) with
  dashed cut lines (Print prints only the labels), or label maker: one line per label to
  copy, or a CSV to import into P-touch Editor / Dymo Connect.
* **CSV of items**: one row per item with what it plugs into, socket, link type, status,
  qty, length, sockets, tags, storage, flags and notes. Cells that a spreadsheet would run
  as a formula are neutralised.
* **JSON backup / import** of every display (outline + model, full fidelity). Import is
  validated with a readable reason when a file is wrong, and never overwrites: a display
  that already exists here comes in as "(imported)".

Decisions:

* **D20. Label-maker output is text, not a device driver.** One line per label works with
  any label maker app; the CSV works with the "database" import in P-touch Editor and
  Dymo Connect. Tape width can be chosen there once you pick a printer.
* **D21. Walls are not labelled**, and loads only on request: cords and gear are what get
  mixed up at teardown.
* **D22. Restore points are not in the JSON backup**: they are a short local undo history;
  the backup is the durable copy.

Not yet: photo per item (listed under Christmas fields), signal links from the diagram,
Phase 6 photo overlay.

## Phase 6 status: photo overlay

Designed after the popular holiday-light planner apps, but every mark on the photo is an
item of the same plan (same IDs, same panel, same undo), not a separate drawing.

* **Photo mode** (Plan / Photo / Checklist). "📷 Add a photo" opens the camera or library on
  a phone; "Try it with a sample house" loads an illustration. Photos are shrunk to 2048 px
  JPEG and stored on this device. Several photos per display (front, back yard…).
* **Draw lights**: pick C9, mini, icicle, pixel, pathway or tree lights and tap along the
  house; Done. Bulbs are drawn along the run in colours from the name (warm white, red and
  green, multicolor…), with icicle drops for icicles. Zoomed out, every Nth bulb is drawn so
  each stays visible.
* **Night** darkens the photo and makes the bulbs glow. **Wiring** draws dashed lines from
  each item to the nearest placed item it is plugged into.
* **+ Add item** (picker; lights go straight to drawing) and **Place from plan** (everything
  not on this photo yet) place with one tap. Drag markers and run corners to adjust
  (corners show on the selected run).
* **Measure**: tap both ends of something you know (a 16 ft garage door) and enter the
  length. Runs then show "~49 ft", and the panel offers "Use ~49 ft as length".
* **Plug in from the photo**: select an item, Move…, tap what it plugs into.
* Pinch or scroll to zoom, drag to pan, Fit. Undo covers every photo change.

Decisions:

* **D23. Placements are model-only fields** (`placements[viewId]` as 0..1 fractions), so they
  never touch the outline, survive text edits and photo resizing, and are copied for next
  year with the views.
* **D24. New items added on the photo start "not plugged in yet"**; wiring is never guessed.
* **D25. Instructions get their own strip above the photo** and the item panel docks below
  it, so neither ever covers a spot you need to tap.
* **D26. Photos are stored once and shared** by copies and restore points; removing a photo
  view keeps the image until the display is deleted (so Undo can bring it back). JSON
  backups (format v2) include the photos; v1 backups still import.

## Plan experience round (after Phase 6)

You asked to drop the text/list input from the Plan screen and make planning faster, after
what other tools do well. The closest relatives of a "what plugs into what" tree are
mind-map apps (MindNode, XMind) and diagram tools (Lucidchart, draw.io, Miro); on phones,
map-style apps put actions for the selected thing in a bottom sheet.

* **The canvas gets the screen.** The outline pane is gone from Plan (and Photo). The text
  editor still exists under ⋯ → **Edit as text…** for pasting a list; it applies live with
  undo, highlights the selected item's line and keeps autocomplete.
* **Selection bar** for the selected item: + Plug in, + Into <parent> (sibling), Duplicate,
  Rename, Move…, Fold/Unfold, Delete. Phones: a bottom bar plus a Details sheet. Wide
  screens: an always-present inspector on the right (so selecting never resizes the canvas);
  narrower windows: it floats over the canvas while something is selected.
* **Mind-map keyboard**: Tab child, Enter sibling, Ctrl/⌘+D duplicate, F2/double-click
  rename on the canvas, arrows navigate (left = what it plugs into), Space fold, Delete,
  / find, Esc. Shortcuts and a colour legend are under ⋯ → Shortcuts and colours.
* **Picker suggestions by context** ("Suggested here"): gear under outlets and plugs,
  splitters after cords, "Another <item>" when filling a splitter or adding beside, another
  run under a light string that daisy-chains.
* **Find** by ID, name, tag or storage spot; jumping unfolds and switches outlet as needed.
* **Fold branches**; a "+N" pill unfolds. Remembered per display on this device. Exports
  (SVG/PNG) always include folded items.
* **Overview minimap** on large screens, only when the plan cannot fit at readable size
  (toggle in ⋯).

Decisions:

* **D27. The outline is no longer on screen** (your call); "Edit as text" keeps the
  paste/bulk path and the round-trip guarantees.
* **D28. Duplicate is a new physical item** (new ID) into the parent's next free socket;
  status, notes, photo spots and anything plugged into the original are not copied. When the
  splitter is full it still adds (socket N+1) and says so.
* **D29. Delete removes only the item**; what was plugged into it stays, unplugged, and the
  selection moves to its parent. "Delete with N below" in the details removes a branch.
* **D30. Selecting only scrolls when the item is hidden**; after adding, the view also
  frames the column to its right (its free sockets). Moving the canvas under the pointer
  broke double-click.

Bugs fixed along the way: dialogs (Edit as text, Copy for next year) stole focus back on
every keystroke; the details panel covered photo markers; the minimap covered items.

## Christmas lights round

You asked for a plan tailored to Christmas lights: SPT-1 with inline females and C9 roofline
females, outlet locations, a visible cord when plugging in on the photo, light colour and
spacing (12″ default), a realistic look, rounded corners for ground stakes, and lights on
bushes.

* **Runs with inline females.** A cord of subtype `spt` (SPT-1/2/3, zip cord) or
  `multi-outlet`, and light strings (C9, minis, icicles, ground stakes), are "runs". With a
  known socket count their sockets are `tap1`…`tapN` plus `end`; `endFemale: false` drops the
  end one. The details show a "Females on this run" stepper and a "Female at the end" box.
  Empty sockets on runs show as "Open female". New presets: SPT-1 zip cord (2 inline + end),
  C9 stringer, Net lights (bush), Bush wrap (minis); C9s, minis, icicles and ground stakes
  now come with an end female.
* **Outlet location** (model-only): chips for Front porch, Back porch, Left side, Right side,
  Garage, Front yard, Backyard, Inside, or typed. It shows on the outlet's diagram box, in its
  group title and in the CSV (`location` column). Other items have it under More details.
* **Photo cables.** Each placed item gets a sagging cable to the nearest placed item
  upstream, coloured like the cord in between (that cord's ID is shown on it), or the item's
  own lead. On a light run it attaches at the end for `end`, otherwise at the nearest point.
  "+ Plug in" on the photo places (or draws) the new item and plugs it in; "+ Add item" asks
  what it plugs into straight after placing ("Later" skips).
* **Light look.** Bulb colours (palettes or any colour), spacing in inches, wire colour and
  Smooth curves are set while drawing (live preview) and in the details. Only choices that
  differ from the item's defaults are stored, so naming a string "red" still makes it red.
  Bulbs are drawn as C9/C7 glass in sockets, minis, ground stakes, icicle drops or pixels;
  real size and spacing once the photo has a scale, never too small to see; at night they get
  a lit gradient, a halo and a soft wash.
* **Rounded corners** cut inside each corner (up to halfway along the neighbouring segments),
  so a few taps make one smooth curve and nothing bulges outside what you drew.
* **Bushes**: a new `area` placement (closed outline, 3+ points, always rounded). Net lights
  draw a diamond mesh clipped to the bush; other lights are wrapped through it.

Decisions:

* **D31. Inline females are socket names, not separate items.** A vampire plug on SPT-1 is
  part of the run; what plugs into it is a child on `tapN`. Taps are not placed on the photo
  individually; the cable attaches at the nearest point of the run.
* **D32. Unknown socket counts stay unknown.** Existing C9/multi-outlet items without a count
  keep their old behaviour; nothing is guessed for them.
* **D33. Wire colour and light options are model-only** (like notes and placements) and
  survive text edits.

## Photo builder round

You asked what other tools offer, for inline females at a chosen spot, and for joining the
end of one strand to the next with an automatic extension cord.

What others do (Nov 2026): Bright Home Designer traces the roofline on a photo, previews
styles with adjustable bulb spacing and estimates footage from one known dimension;
LumiSketch does photo mockups for permanent RGB lighting; LightQuoter and QuoteIQ measure
rooflines on satellite images; Clipa turns footage by difficulty into proposals. All of
them note that lengths from a flat photo are estimates.

* **Inline females on the photo.** A path placement can hold `taps` (0..1 along the run);
  females without a stored spot spread evenly after the last stored one. Females show as
  small socket icons (white = open) on the selected run, on zip cords while Wiring is on,
  and on every run while plugging in or drawing. ✂️ Add inline female splices one in where
  you tap; dragging slides it; tapping an open one plugs a strand or a new item into it.
  Renumbering (tap1, tap2… from the plug end) moves what is plugged in with its female.
* **Zip cord on the photo.** SPT and multi-outlet cords are drawn as runs (a plain wire in
  the cord colour), like lights.
* **End to end.** Starting a drawing within reach of an open female snaps to it and plugs
  the new run in there. Plugging a strand in (or into a female on a run) where the ends do
  not meet adds a green extension cord, sized with ~15% slack plus a foot to the next of
  6, 9, 15, 25, 40, 50, 75, 100 ft once the photo has a scale; unsized without one. Markers
  plugged into markers (an inflatable into an outlet) never get one. Off switch: photo ⋯.
* **Cables** to the selected item show their straight-line length once measured. In
  "Tap what it plugs into", tapping a run picks its nearest open female.
* **Measure** has size chips (double/single garage door, front door width and height,
  window).

Decisions:

* **D34. Female positions are per photo.** Reordering females on one photo resets custom
  spots on the run's other photos to even spacing, so numbers and spots never disagree.
* **D35. Auto cords only where a strand is involved** and the gap is over 1.5 ft; they are
  ordinary items (undo removes them, delete or re-plug like any cord).

## Shopping list and saved pictures

The two gaps you picked from the photo builder round.

* **Shopping list** (`src/export/takeoff.ts`, pure). Lights drawn as runs are grouped by
  type, colours and spacing: feet (the item's length, else measured on a photo, marked ~),
  bulbs for C9/C7 and ground stakes (split by colour as they repeat along the run), and
  "buy ~N ft with 10% for corners". Lit bushes list their size and, for nets, how many
  4×6 ft nets cover the front. Zip cord: feet plus inline and end females. Extension cords
  by length and colour; splitters, timers, controllers and props by name. Retired items are
  left out; "Only New this year" keeps just the purchases. Copy as text, CSV, IDs jump.
* **Save picture** (`src/photo/Picture.tsx`). The overlay is rendered once more as a
  standalone SVG at the photo's own size (as if shown 1400 px wide, so bulbs stay visible),
  drawn over the photo on a canvas, darkened for the night look, and saved as JPEG. Share
  appears where the browser can share files (phones). Bulb sockets now take the wire colour
  from the stroke instead of a CSS variable, so the same shapes work inside an image.

Decisions:

* **D36. Lights only by default** in pictures (no IDs, markers or cords): it is the picture
  you show people. Zip cord drawn along the house counts as wiring and shows with cords.
* **D37. Multicolor means red, green, blue, orange, yellow** everywhere (the name and the
  palette now agree).

## Photo guide round

You asked for the first step on an empty photo to be an outlet or measuring, the difference
between a C9 roofline run and a C9 stringer, remembering the last colours, a swap ends
button, more accurate measuring, and what else is missing.

* **Step guide** on each photo: Measure → Outlets → Lights → Plug in, with the next step's
  button (place O01, draw lights, plug L03 in…). Measuring can be skipped; the strip can be
  hidden (per photo, on this device). "+ Add item" opens with "Start here" (place the
  outlet, measure the photo) until the photo has both.
* **C9 strings vs stringers**: picker hints, and the shopping list counts 25-bulb strings
  (bulbs included) for pre-made runs, and a spool, bulbs by colour, male plugs and females
  for stringers (a C9 run named "stringer", "spool" or "bulk").
* **Remembered looks** (`display.lightLooks`, model-only, per kind of light, bushes apart):
  new lights from built-in presets take the last look chosen for their kind, while drawing
  or in the plan; your own presets keep their colours. "Use this look on all N" matches them.
* **Swap plug and end** reverses a drawn run; inline females keep their spots and renumber,
  plugs move with their female. A plug icon marks the male end of the selected run.
* **Several measurements** (`view.measures`): the scale is total feet over total pixels;
  the banner lists them (remove any) and shows the spread, warning above 6%.
* **Undo and redo** buttons on the photo; the message after a change no longer blocks taps.

Decisions:

* **D38. The guide points, it does not block.** Measuring is optional (Skip) because a photo
  is useful without lengths; the steps stay visible until done or hidden.
* **D39. A remembered look belongs to the display**, so it travels with backups and "Copy
  for next year", and a different house keeps its own colours.

## Trace and photos round

* **Follow edges** (`src/photo/edges.ts`): the photo is shrunk to about 640 px, turned grey,
  blurred lightly and run through a Sobel filter once per photo. A tap snaps to the
  strongest edge within 10 screen px; between taps the run is the cheapest path along edges
  (Dijkstra on 8 neighbours, cost low on strong edges) inside a corridor of 12% of the
  distance around the straight line, simplified with Douglas-Peucker. If the found path is
  not mostly on edges, the straight line stays. A toggle in the drawing bar, on by default.
* **Shopping list per photo**: "What <photo> needs" lists items on that photo plus
  everything upstream of them; lengths come from that photo first. Opened from a photo, the
  list starts there. Photos can be renamed (Front of house, Back of house, Left side…).

Decisions:

* **D40. Tracing stays near your taps.** A wider search would also find the gutter, the wall
  or a window; tapping each corner (eaves and peak) is more reliable than guessing.
* **D41. No new libraries**: edge finding is ~200 lines of plain TypeScript.

## Safety, install and sync round

* **Keep plans safe** (`src/store/safety.ts`): the app asks the browser to keep its data
  (`navigator.storage.persist`) after the first real edit; a backup reminder after 40 edits
  never backed up (or 25 edits and 14 days), snoozed for a week by "Later" and not shown
  while sync ran in the last 14 days; a one-time iPhone tip to add the app to the Home
  Screen. **New version**: the build id is baked in and published as `version.json`; the
  app checks it shortly after opening, every 30 minutes and when it comes back to the screen.
* **Cords that no longer reach**: with a measured photo, a cord whose length is under
  1.15 × the gap + 1 ft is flagged; the fix picks the next common length.
* **Install sheet and install mode** (`src/export/installSteps.ts`, `src/ui/InstallSheet.tsx`):
  steps in plug-in order, "Start at O01 …", "Plug L02 into C01's tap 2"; numbers on the
  picture match the steps.
* **Shapes** (`src/photo/shapes.ts`): outline, arch, wrap and mega tree are generated from a
  few taps and stored as ordinary runs.
* **Phone precision**: press and hold for a magnifier while placing; the photo takes the
  screen while drawing.
* **Sync** (`src/sync/`): a 24-character code (120 random bits, Crockford base 32) is the
  only secret. HKDF-SHA-256 derives a lookup id and an AES-GCM-256 key from it; the plans
  (gzipped JSON) and each photo are sealed with a fresh IV and bound to what they are, so
  blobs cannot be swapped. The server (`supabase/migrations/*_hwd_sync.sql`) is a few
  security-definer functions over two `hwd_` tables with row level security on and no
  policies: they store and return blobs by lookup id, with an optimistic revision number.
  Merging is per display with a hash of each and the hashes at the last sync: one side
  changed → it wins; both → the newer wins and the other is kept as a restore point; a
  delete is followed unless the other side changed it since. Sync runs on opening, a few
  seconds after edits, when the app comes back, and every 90 seconds while open.
* **Follow edges, tuned on real house photos**: Sobel on each colour channel (blue sky over a
  grey roof of the same brightness counts); the path cost also prefers stepping along edges
  that run the way of the line; the run may end on any edge within reach of the tap (and
  start anywhere near the first tap), with a small cost for ending further from it, then
  carries on along its straight edge while that brings it nearer the tap; a path within
  3 map px (or 3%) of a straight line becomes that line.

Decisions:

* **D42. Sync talks to a server only once you turn it on.** The server is the hwd_ tables and
  functions in the shared Supabase project (applied 2026-11-24; signed-in users of the other
  apps cannot call them, only the public key can). Supabase's linter warns that the public
  key can call these security-definer functions: that is the design, as they are the only
  way in and each needs the lookup id from a sync code.
* **D43. The code is the key, with no account.** Simple for a family (type it on the second
  device), and the server never holds anything readable. Lose the code and the cloud copy is
  unreadable, but every device still has its plans and can start a new code.
* **D44. A sync link never joins by itself**: it opens the join screen with the code filled
  in, so a link from someone else cannot quietly send your plans to their copy.
* **D45. Joining checks the code finds synced plans** before anything is sent, so a typo
  cannot start a new empty copy.
* **D46. Edges are tuned on real photos but tested on drawn ones**: the photos used for
  tuning are not in the repository; the unit tests draw the same situations (a downspout at
  the corner, a wobbly hazy edge, blue sky over a grey roof).

## Install round

* **Zip cords** (`plugIntoCord`, `nearbyUnplugged` in `src/photo/actions.ts`): plugging into
  an SPT-1 zip cord or C9 stringer without naming a female splices one at the point of the
  cord nearest the item's plug end, or uses an open one within 2 ft of it. A zip cord drawn
  on the photo starts with only its end female. An item within 4 ft of its female needs no
  extension cord (its own lead reaches); further, one is added as before.
* **Phones**: the photo toolbar is one scrolling row with its ⋯ menu pinned, the step guide
  steps aside while something is selected, and the selected item's actions are one row.
* **Tabs**: Photo, Plan, Install, remembered per device (Photo the first time).
* **Install tab** (`src/ui/InstallTab.tsx`): install steps and take-down steps
  (`takedownSteps`: the install order reversed, outlets left out, with storage spots).
  Screen Wake Lock while it is open.
* **Printing**: the install sheet takes include options (photo, steps, what to buy, plan
  diagram) and a take-down variant; the plan diagram prints one outlet per page from the
  same SVG as the PNG/SVG download.
* **Tall layout** (`direction: 'tall'` in `layoutDisplay`): an indented tree, 44 px per
  level, wires down a trunk 16 px in from each item's left edge and across to the child,
  socket labels on the trunk. Same items, wires and labels as the wide layout.

Decisions:

* **D47. Females go where things plug in.** Placing females first and then filling them was
  the slow part; real vampire plugs go wherever an item needs one.
* **D48. Install replaces Checklist.** The plug-in order is what you follow on the day; the
  outlet-by-outlet list and its separate "Verified" button are gone ([verified] in the
  outline still counts as up).
* **D49. Tall on phones, wide on computers**, each switchable and remembered per device.

## Labels round

* **Labels** (`src/export/labels.ts`): the ID, then one line you need in your hand: a cord's
  length (both ends get the same label, so the two ends pair up), where lights and props go
  (the item's Location), or the gear's name. Route and storage are optional extras. Formats:
  flag (two faces with a wrap strip; the far face upside down so it reads from the other
  side), small, large, label maker (text or CSV).
* **Zip-tie marks** (`display.marks`, model-only): `colors` gives each outlet a tie colour
  (`tieColor`, handed out distinct when turned on, editable), and everything powered from it
  gets that colour; `stories` gives one tie per story (`story` on items: 1 = ground or first
  floor). Both off by default. The label sheet counts labels and ties by colour; the Install
  tab and install sheet show the dots; steps say "(2nd story)".
* **IDs are never reused** (`display.idHigh`): deleting the highest-numbered item, or an item
  changing kind, remembers its number so the next new item gets a higher one. Stored only
  while it is above every ID still in the plan.
* **Labels you can tune** (labels round, part 2): which (scope, new, not printed yet with
  `labelPrinted`, per-item `labelSkip`), what they say (cord length or name, place or name,
  per-item `labelText`), and the stock: Avery 5160 (3 × 10, 2⅝ × 1 in, top 0.5 in, left
  0.1875 in, gap 0.125 in) and 5167 (4 × 20, 1¾ × ½ in, top 0.5 in, left 0.28125 in, gap
  0.3125 in) laid out one sheet per page with `@page { margin: 0 }`, a start position, any
  custom size, flags on anything wider than 2.2 in. Text scales with the label height.

Decisions:

* **D50. Physical marks are optional and discreet.** Coloured tape was too visible; zip ties
  in a colour per outlet and a count per story say "which circuit" and "which ladder" without
  reading anything.
* **D51. Labels say what you need in your hand**, not the route: the route changes when you
  re-plan, the cord's length and where the lights go do not.

## Replacing Holiday Display Blueprint

This app is now the one planner; Holiday Display Blueprint is retired (no data migrated: it
held only test entries). From the Blueprint we took only what was worth it:

* **Excel export and import** (`src/export/workbook.ts`): an Items sheet plus a Display sheet.
  Import builds the model from the rows and writes the outline with `syncFromModel`, the same
  path as diagram edits, so IDs and model-only fields (location, circuit, storage, notes)
  survive. Tested as a round trip on both fixtures: export → import → outline → export gives
  the same sheet.
* **Device list for other tools** (`src/export/devices.ts`, `holiday-devices` v1), so the
  show-control dashboard reads this app's items instead of keeping a third inventory.
* **One-tap Back up** in the top bar (the existing JSON backup).

Not taken (already here, or not wanted): the property layout and zone-map editor, photo
galleries, multi-page navigation, the Blueprint's cloud sync (this app has its own, D42–D45),
the separate lighting stock catalog, Field Mode (the Install tab does that job), the iOS
companion plans. Load totals, quick-edit
and season duplicate were offered and declined for now.

Decisions:

* **D52. Our own .xlsx code instead of SheetJS.** The npm build of SheetJS (0.18.5) has
  unfixed security advisories and newer builds are not on npm. A ~200-line reader/writer on
  `fflate` (8 KB, the one new dependency) covers text and number cells, shared strings and
  inline strings, and is loaded only when you use Excel.
* **D53. Excel import never merges.** It always creates a new display, like a backup import of
  a display that already exists; merging rows into a live plan could silently rewire it.
* **D54. The device file is export-only and versioned.** Readers should check `format` and
  `version`; watts and amps are as entered, never estimated.

## Name and brand

* **Plug & Glow** ("Plan the lights. Plan the power."), formerly Wiring Sketchpad. The name is
  in `src/brand.ts`; the header shows the logo and name (logo only on phones); the page title
  follows the open display. Internal names stay as they were so nothing breaks: storage keys
  (`wiring-sketchpad.*`), the backup and workbook format ids, the sync salt, and the
  repository and its web address.
* **Logo**: a C9 bulb glowing on a green cord with a plug (`public/icon.svg`; PNG icons are
  rendered from it, square, so phones round the corners themselves).

## Season round

Six features from the "what's next" list (#4, #5, #6, #8, #9, #10), all on top of the model
so they survive outline edits, backups, sync and Copy for next year.

* **Needs fixing** (`node.fix`, model-only): a note per item, set in Take down or the
  details. Shown on the photo (🔧), in Put up, in the Excel sheet (`needs_fixing`) and first on
  the shopping list ("Fix or replace", even when only new items are listed). Copy for next
  year keeps it: the fix happens in the off season.
* **Storage bins** (`src/export/bins.ts`): a bin is just the item's existing `storage` text,
  matched ignoring case and spaces, listed in natural order (Bin 2 before Bin 10). The Pack
  view in the Install tab assigns, renames (rewrites `storage` on every item in it), finds
  ("Where is") and ticks `packed`. Bin labels print one per bin. Outlets are not packed.
* **Prices and budget** (`src/export/prices.ts`): each shopping line has a stable key
  (`section|item`) and a unit to buy in (string, stake, ft, net, strand, cord, each). Prices
  live on the display by key (`display.prices`, kept by Copy for next year) and ticks in
  `display.bought` (cleared). Money is shown in US dollars.
* **Gear numbers across plans** (`src/model/gear.ts`): the gear prefixes (C, S, K, P, T)
  take the next number above the highest in any plan (`withGearHighs` wraps the display
  before each change), so two plans never hand out the same new number. A clash is the same
  ID with a different spec (kind, subtype, length, colour, or name); "Give it a new number"
  renumbers it in one plan (links and comments follow; an auto restore point is saved
  first), "Same as" copies the other plan's spec. Reusing a piece (`NewItem.useId`) keeps its
  number in the new plan.
* **House and yard scales** (`view.yard`, `measure.on`): yard measurements fit
  feet-per-pixel = k / (y − h) by least squares on 1/fpp against the row (things on flat
  ground shrink linearly with distance); one measurement gives a constant. The house scale
  ignores yard measurements. Each item uses the yard scale when it sits below `ground` (just
  above the farthest yard measurement) unless `node.scaleOn` says otherwise; lengths in the
  yard are integrated in short pieces since the scale changes along them.
* **Suggest the roofline** (`src/photo/roofline.ts`): a small line-segment detector on the
  existing edge map: pixels whose edge direction agrees within 22.5° grow into regions, each
  long thin one is fitted with a line (principal axis), near-vertical ones (over 62° tilt)
  and ones in the bottom fifth are dropped, sky just above (a flood fill of smooth pixels
  from the top row) ranks ×2.5, the lower half ×0.5, and pieces of one edge (in line within
  3 px and 4°, at most 2% of the photo apart) are joined. Tuned on real house photos. Shown
  while drawing a free run; the + chip, not the line, takes the tap, so tapping along the
  roof still places points.

Decisions:

* **D55. Bins are the storage field, not a new object.** Anything that already has a storage
  spot is already in a bin; renaming a bin is renaming that text. No bin list to keep in
  step.
* **D56. Gear numbers are shared, light numbers are not.** A cord or splitter moves between
  plans and carries one label; lights belong to the place they hang, so L01 can be in the
  front plan and the back plan. Example plans are left out of the shared numbers.
* **D57. Yard scale by depth, not a full perspective model.** Two measurements on flat
  ground give the depth falloff with no camera calibration; the house wall stays a single
  scale because it faces the camera.
* **D58. Suggestions take a deliberate tap.** A tap on the photo still places a point; only
  the + chip adds a whole edge, and Undo point takes it back in one step. Suggestions can be
  turned off and are off in the tests so their taps stay exact.

## One editor, two apps

The Goodnight Glow CRM (a private business app) had its own copy of this editor since
2026-11-24. From now on there is one editor, here, and the CRM uses this repository's `src/` as
it is, at a pinned commit. Nothing about this app changes for its users.

* **D59. One editor, kept here.** The CRM copies `src/` at a commit and checks it never edits
  those files; its own features (customers, prices, jobs, storage) live in its own code around
  the editor. A change made here reaches the CRM when it moves its pin forward.
* **D60. Storage goes through a backend.** The editor calls `store/backend.ts`; this app installs
  `createDexieBackend()` (`browser/dexieStore.ts`, the same IndexedDB database and keys as
  before), the CRM installs one over its server. Browser-only code (IndexedDB, downloads, local
  preferences, unsaved-edit copies) lives in `browser/`, so the core runs anywhere.
* **D61. Features are switches the host sets.** Sync, backup reminders, the update notice, the
  brand, gear across plans and Pack (bins) are on here; the CRM turns off the ones it does its
  own way. The load check (from the CRM) is off here, as Phase 3 decided; turn it on in
  `createDexieBackend()` if you ever want it.
* **D62. From the CRM:** lengths measured elsewhere offered when measuring a photo (none here),
  the sheet's buttons pinned to the bottom on phones, CSP-safe print styles, and photo ids a
  host may choose. Ratings on cords and splitters ride along on presets, shown only with the load
  check.


## Measure from above and quieter drawing helpers

* **Follow edges and Suggest edges are off by default** and are now two small icon buttons
  (🧲 ✨) at the end of the drawing bar. Tapping the points yourself was easier and more
  precise; the helpers stay for anyone who wants them (`localStorage` `'1'` turns each on).
* **Measure from above** (`src/photo/aerial.ts`, `AerialMap.tsx`, `AerialMeasure.tsx`,
  `browser/geocode.ts`): the Goodnight Glow CRM's aerial measuring, brought to the standalone
  app as a host feature (`features.aerial`, optional; on here, absent in the CRM, which has its
  own on its server). The length maths is the CRM's (`packages/shared/src/aerial.ts`), so a
  house gets the same feet in both apps. Runs are stored as tapped points (`display.aerial`,
  model-only, carried through outline edits and Copy for next year); lengths are worked out
  each time. Level and sloped runs are offered in the photo's Measure as known lengths (the
  editor's existing `knownLengths`, "Measured from above").
* **No map library.** A small Web Mercator tile view (pan, pinch, wheel, + and −, crosshair,
  tap to add a point; no double-tap zoom, since two quick taps are two points). When the
  panel below changes height the photo keeps its place under the top edge, so a point just
  tapped doesn't jump.
* **The photos load straight from the browser** (no server here): USGS tiles
  (`USGSImageryOnly`, its own pixels to zoom 16, shown to 18) and Indiana's ImageServer
  (`exportImage`, 3 to 6 inch). Indiana's server draws every picture on request and has no
  tile cache, so one 1024-pixel picture covers 4 × 4 tiles (a phone screen is about 4
  requests, not 25); a picture still missing 10 s after the map stops is asked for again,
  twice at most; when pictures fail, the map offers the other source.

Decisions:

* **D63. Public imagery only.** Indiana's (CC0) and USGS (public domain) allow measuring and
  keeping the results; Google's terms forbid tracing their imagery (same reasoning as the CRM).
* **D64. The address lookup runs sealed off.** The Census geocoder has no CORS, only JSONP.
  Its script runs in a sandboxed `srcdoc` frame (`allow-scripts` only: an opaque origin with
  no access to this app's IndexedDB or settings) and only the coordinates come back, checked,
  by `postMessage`. Only the typed address is sent; "I'm at the house" uses the device's own
  location and sends nothing.
* **D65. A feature that reaches out says so.** "Nothing leaves your device" now names the two
  exceptions you start yourself: sync and Measure from above.

## Photos new enough for new neighborhoods

Measure from above showed bare lots in newer neighborhoods. The State flies each third of
Indiana every 3 years, and its "Current" set is each area's latest flight (2022 to 2025);
much of Hancock County is from 2022. USGS (NAIP 2022 here, cached to zoom 16) is older still.

* **Every set that covers the house, with its date** (`browser/aerialDates.ts`): the State's
  catalogs answer which photos cover a spot, and their names carry the year
  (`in2022_02971650_06`, `IN2024_…`); Esri's date service (`World_Imagery_Metadata_<year>_r<n>`,
  newest found from its list) gives the date and source ("Vantor, July 2025"). The picker lists
  each set with its date; the newest is opened (`pickSource`: newest year, the sharper set on a
  tie; Esri when its date can't be read but the State's photo is two or more years old). Esri's
  date service is sometimes slow or errs, so it is asked twice and never gates the choice.
* **Indiana counties 2024** (`Indiana_County_Collect_2024_Imagery`, 3-inch) where a county had
  a flight between the State's.
* **Esri World Imagery** in Plug & Glow (`features.aerialEsri`): in Hancock County it is Vantor
  satellite from July to October 2025, about 1 ft a pixel, opened at zoom 19 where it is sharp
  (`houseZoom`).
* An old photo says so, with the fallback: tape the front wall and type the length in Measure.

Decisions:

* **D66. Esri in this app only, by the owner's choice.** Esri grants the right to trace features
  from World Imagery by hand; the tiles come from the keyless `server.arcgisonline.com` service
  (Esri calls it mature and points apps to its keyed service: move to a key if it is retired).
  The Goodnight Glow CRM keeps public imagery only (a business may need an Esri account).
* **D67. Show the photo's age rather than guess.** No public source can show a house built after
  its last flight; saying "This photo is from 2022" turns a puzzling empty lot into a clear next
  step.

## Lengths from Google Maps

The simple path, suggested by the owner: measure the roof in Google Maps with its own Measure
distance, type the length in, and use it as the photo's scale.

* **🗺 Google Maps in Measure** (`src/photo/GoogleLengths.tsx`, host switch
  `features.mapsLengths`, on here): a link to Google Maps in satellite view (Maps URLs, no key;
  centred on the house when Measure from above has found it), short how-to, and a name + feet
  form. The lengths are kept on the display (`display.lengths`, model-only, carried through
  edits and Copy for next year) and offered with the lengths from above under "Your measured
  lengths"; a measurement made from one is named "Front eave (Google Maps)".
* **Measure from above moves to the photo's ⋯ menu** (and a link in the Google Maps panel), so
  Measure shows one simple option.
* **One list of lengths you measured yourself** (`src/photo/LengthForm.tsx`): the Google Maps
  panel and Measure from above ("Measured in Google Maps or with a tape?") share the add form (type or 📋
  paste, quick names) and `display.lengths`; each keeps where it came from (`via`: "Google
  Maps", "measured") for the photo measurement's name.
* **📋 Paste** (`src/photo/lengthText.ts`): Google Maps has no share or export for a
  measurement and a web app can't read another app's screen, so the nearest to automatic is
  copy and one tap. `feetFromText` reads Google's "Total distance: 42.30 ft (12.89 m)", feet and
  inches, metres, km, miles or a bare number; pasting into either box puts just the feet in.

Decisions:

* **D68. Google's tool, our numbers.** Google's terms forbid tracing its imagery in another app,
  but measuring in Google Maps and typing the result is the person's own use of Google's app.
  So the app links out and takes the number; it never shows Google imagery.

## Naming plans

Plans piled up as "New display 2026". **New** now asks for a name right away (**Later** keeps
the default), and ⋯ → **Rename this plan…** renames any plan. The name stays the heading line
of the outline (`src/outline/title.ts`: `retitle` rewrites the first line, or adds one), applied
through the same path as an Edit as text change, so the name, the text, the season read from the
name and Undo all agree.

## Google Maps from Measure from above too

The owner looked for Google Maps on the Measure from above screen and didn't find it: it was only
in the photo's Measure panel. Now **🗺 Google Maps ↗** sits next to *Find the house* and opens
Google Maps in satellite view on the spot the map shows when tapped (`googleMapsUrl`, the same
link as the panel), and the add-a-length section is named for it: **Measured in Google Maps or
with a tape? Add it here**, with the same link and the short how-to.

## Plugs and females you can see

Which end of a strand is male and which female wasn't obvious on the photo, and plugging in
went through buttons. Now (`src/photo/PhotoEditor.tsx`):

* **Connectors drawn to read on any photo**: the plug (male) is a dark body with a white
  outline and two prongs pointing off the end; a female is white with a green ring when open,
  dark green when in use. With Wiring on, every strand shows them (before, only the selected
  one and zip cords). A strand plugged into the female where it starts shows one **joined**
  connector, not its plug over the female. A dismissable key explains the three.
* **The selected strand** labels its ends ("plug", "open", "→ L02", "plug · in L01") and shows
  small arrows the way power flows, plug to end.
* **Direct plugging**: drag a strand's plug onto an outlet, splitter, open female, or a zip
  cord (a new female goes in there); targets exclude the strand and everything it powers. The
  target rings green with "Plug into L02 end · ~14 ft away". Dropping uses the same action as
  Move… (and adds a cord when it doesn't reach); tapping the plug starts Move…. Open females
  pulse while choosing where something plugs in.

Decisions:

* **D69. Show the ends, don't explain them.** Shapes that look like the real thing (prongs vs
  slots) plus one key beat a paragraph of help; labels appear only on the selected strand so the
  photo stays readable.
* **D70. Drag the plug.** Plugging in is what you do with the real plug, so the photo lets you
  do that; the step-by-step way (tap, then tap the target) stays for anyone who prefers it.

## Halloween plugging and a bulb count

* **Items placed as points** (inflatables, props, splitters, timers, cords) get the same plug,
  beside the marker, amber-ringed while not plugged in; drag it onto what it plugs into, or tap
  it to choose. Outlets (the wall) and totes have none. Splitters, smart plugs and cords that
  say how many outputs they have show "2 free" / "full" (with Wiring on, and while choosing
  where something plugs in); a full one rings red ("S01 is full") and doesn't take the plug,
  where Move… would let it go over. Halloween plans are mostly these, not strands.
* **The plug key** moved to the top of the photo (the lawn, where Halloween items stand, is at
  the bottom) and lets taps through except its ✕; on phones it is one short row.
* **💡 Bulbs** (`bulbTally` in `src/export/takeoff.ts`): strands only, from each strand's length
  (typed, or measured on a photo) at its spacing, times its quantity, the shopping list's own
  count; bushes and mega trees are bought by the net or strand. Shown in the photo's corner
  (that photo; "Measure the photo to count bulbs" until it can) and in the counts line (the
  plan).

## A tidier phone photo and a realistic night

* **Compact unless zoomed in** (the photo under ~1100 px on screen on a phone, ~1700 px on a
  computer; it was phones only until the next round): strand tags show the ID only (the selected strand, or zooming in, shows feet and
  bulbs), a short cord's tag is "C06 ⚠", connectors are drawn 80% size.
* **The plug key** opens for 7 seconds when it first shows, then folds to a small "?" that
  reopens it; ✕ folds it (remembered).
* **🌙 Night is a preview**: cables, tags, connectors, item plugs, free counts, the key and the
  bulb note are hidden. The photo gets a blue-hour grade (a sky-to-ground tint multiplied in,
  darker edges, less colour) instead of plain dimming. Glows blend as light (`mix-blend-mode:
  screen`): each strand's near glow, a wider spill a few bulb-widths below it onto the eaves
  and wall (rooflines and eaves, not stakes or bushes), bulb halos, pools of light on the
  ground under path stakes, and a warm glow around inflatables and lit props (power gear
  fades). The saved picture uses the same grade on its canvas and adds the lights with the
  `screen` operation.

Decisions:

* **D71. Night shows the display, not the plan.** Planning marks (IDs, cables, connectors)
  stay in the day view; night is for seeing how it will look and sharing it.
* **D72. Less text on phones, more on demand.** The ID is enough to find a strand; its numbers
  are one tap (or a zoom) away.
* **Dusk to night** (`src/photo/night.ts`): a slider on the photo while Night is on, 0 (dusk:
  a light blue-lavender sky tint, little edge darkening, more colour, softer glows) to 1 (full
  night); 0.8 by default, about where night was. The level sets CSS variables on the photo
  (sky colours, edge, saturation, glow strength on the `.glow` groups) and the saved picture's
  canvas grade. Remembered on this device.

## Smooth night on phones, a shorter menu, a clearer plan, white zip cord

* **Night without slow effects.** SVG blur filters and `mix-blend-mode` made night pan and
  slide slowly on phones (Safari draws both on the CPU, and again on every frame of a pan).
  Now: the sky is a 256 px canvas stretched over the photo (`paintNightSky`, also used for the
  saved picture), the glow is two SVG layers blurred with CSS `filter: blur()` (near glow,
  spill below the eaves; drawn once, memoized, their own layers so a pan only moves them), and
  the slider changes only the canvas and a `--glow` variable while it moves (the level is kept
  on release). The saved picture keeps a real SVG blur, off screen. Throttled phone
  emulation: night panning about 600–650 ms per 20 moves against ~710 before (day ~430–460);
  slider ~35 ms per step against ~50.
* **Short tags on computers too**: the photo is compact until zoomed past ~1700 px on screen.
* **⋯ menu in groups**: the common ones on top, then 🖨 Print and labels, 🕘 History and
  📁 Backup and files as `<details name="menu-group">` rows (one open at a time); choosing an
  item closes the menu and any group. Nothing was removed (the Back up button stays in the
  bar; Install also has the print buttons).
* **Plan**: the card's + is whole (cards no longer clip it); "Overall" is "All outlets"; a
  colour key in the corner (wide screens; phones have ⋯ → Shortcuts and colours); a smaller
  overview map; watts and amps leave the cards unless the host turns on load check
  (`features.loads`, `LayoutOptions.watts`); **📷 On photo** for a selected item that is
  drawn on a photo.
* **White zip cord**: a "SPT-1 zip cord (white)" item, a Colour choice on every cord
  (green, white, black, brown, orange) that also changes a colour word in the name so Edit as
  text keeps it (`recolour`), white wire drawn with a thin dark edge so it shows on pale trim,
  and "SPT-1 zip cord (white)" bought apart from green in the shopping list.

Decisions:

* **D73. Effects a phone draws cheaply.** Stretched pictures and CSS blur on layers; no SVG
  filters or blend modes on screen.
* **D74. Fold, don't remove.** Every menu option stays one or two taps away.

## Night kept basic

* Night crashed Chrome on iPhone (it reloaded with "Can't open this page"), most likely from
  memory: the strand glow layers were photo-sized and promoted to their own layers
  (`will-change`), each blurred. Night is now just the sky (the small stretched canvas) and
  each bulb's own halo, with the dusk-to-night slider. Gone: the strand near glow and spill,
  pools of light under path stakes, the glow around inflatables and props, and all
  `will-change`. The saved picture matches (no SVG blur either). The halo strength follows the
  slider through `--glow` on each halo, not on groups.

Decisions:

* **D75. Night is the sky and the bulbs.** Effects that cost memory or a GPU layer the size
  of the photo stay out; this replaces the strand glow in D73.

## Light lines don't drag

* Dragging a whole strand, zip cord or bush moved it, and on an iPhone that happened by accident
  when the finger started a pan or pinch on a line. Now a press on a line goes to the photo
  (pan, pinch); a tap still selects it (or plugs in, ticks, etc. as in the current mode). Its
  points still drag one at a time once selected; markers still drag.

Decisions:

* **D76. Lines move on purpose only.** A pan or zoom can start anywhere on the photo.

## The plan shows what the photos know

* `photoNote` (`src/export/takeoff.ts`, pure): a strand's feet from a photo when none is typed
  and its bulbs (as the shopping list counts them; bushes are bought by the net, so none), and,
  once the plan has a photo, whether an outlet, light or prop is on no photo yet (cords and
  splitters are drawn as cables, so they never are). The diagram takes it through
  `LayoutOptions.note`, after the card's own details. A **📷 N not on a photo** chip in the
  Plan bar highlights those items (dims the rest); it resets with the plan.

Decisions:

* **D77. The plan is the checklist.** What still needs a place on the photo is visible where
  the wiring is planned.
* The night level's storage and the sky painter moved to `src/browser/night.ts`: the CRM checks
  the core against its server runtime (no `localStorage`, no canvas). Plug & Glow now runs the
  same check in its build (`tsconfig.core.json`, with `types/core.d.ts` for `structuredClone`
  and `Blob`), so browser-only code in the core fails here first.

## Zip ties at takedown

The ties go on as things come down, so the take-down checklist says so (the CRM turns these
steps into its takedown checklist).

* **D78. Take-down steps say which ties to add.** When marks are on, each step gets
  "Add 2 red ties." after the story note and before the storage spot (`tiesText`, the same words
  as the labels); a cord gets "at each end", like its labels. Stories without a colour say
  "Add 2 ties."; colours without stories always one tie. Put-up steps and marks-off output are
  unchanged. Where the dots sit beside a take-down step they are hidden from screen readers,
  since the sentence already says it.
* **D79. Colours by place, and enough colours for a big house.** Ground stakes (`pathway`
  lights and yard-stake splitters) get brown and trees and bushes (`tree` lights, anything drawn
  as an area on a photo, or named or tagged tree, bush, shrub, hedge, trunk…) green, instead of
  their outlet's colour: those ties sit in mulch and leaves, and those items are usually next to
  their outlet anyway. `marks.ground` and `marks.greenery` hold the colour (`false` = their
  outlet's); they are set to brown and green the first time colours are turned on, so plans that
  already had colours on keep their ties until you choose. Any item's own `tieColor` wins over
  both (each row shows "Auto: Green (trees)" otherwise). New outlet colours skip the colours kept
  for places, and when there are more outlets than colours they come round again in outline
  order. The tie logic now lives in `src/export/ties.ts`, free of the diagram layout.
* **D80. Marks go at the plug.** Ties and labels go just behind the male plug, which sits at
  the outlet or the connection, out of sight, so nothing has to come off for the season.
  Take-down steps say "Add 2 red ties at the plug." (cords still "at each end"). For labels that
  stay on: a **wrap** label-maker format (each line three times, for flexible laminated tape
  wrapped round the cord) and an optional **which outlet** line ("on O03"), which settles two
  outlets that share a tie colour on a big house. Both are off unless chosen.
* **D81. Zip ties on the plan and the photo.** The layout gives each item card its ties and
  each outlet card its colour (from `ties.ts`, which imports no layout, so no cycle), on a row of
  its own at the card's foot: the card grows by that row only when marks are on, so nothing
  overlaps its text or the + on its edge, and with marks off cards are unchanged. The row is dots
  (outlined, so white shows; printed in colour) and words ("2 red ties"), which screen readers
  read as part of the card and black-and-white printing keeps. The SVG export and the printed
  plan draw the same, with the key under the title. The photo stays clean: only the selected item
  shows its ties (by its plug end), and the take-down install sheet's photo shows each item's under
  its number. `tieMarks()` draws none unless asked and none at night, so Night, Save picture and a
  host's picture for mockups (`renderPicture` without `ties`) never show them.
* **D82. Zip ties on bin labels.** With marks on, each item a bin label lists ends with its
  ties, dots and words ("L01 C9 roofline run · 2 red ties"), and the label carries the same key
  as the plan ("Zip ties: Colour = outlet (brown = stakes, green = trees) · dots = story"), but
  only when something in that bin has ties. Unpacking at install, what comes out of a bin can be
  matched to its outlet and story before the ties come off. The words make it readable printed
  in black and white; the dots print in colour. Marks off: the labels are as before.

## One plan, copied and pasted

Moving one plan to another phone, or into a business app built on this editor (the CRM), took a
backup file: download it, find it, import it. On an iPhone that means the Files app, and a
Home Screen web app can't be a share target there.

* **D83. Copy plan to paste elsewhere / Paste a copied plan.** ⋯ → 📁 Backup and files. *Copy*
  puts the open plan on the clipboard as a backup with just that display and the photos its
  views show (`planCopy`, the same format and version as a backup file, so either way of moving
  it reads the other). *Paste* reads the clipboard and imports it through the same path as
  *Import a backup* (`importBackupText`): a new display, photos stored first (a host keeps its
  own photo ids), and a display already here comes in as "(imported)", never overwritten.
  Safari allows a clipboard write only straight from the tap, so the text goes over as a promise
  inside a `ClipboardItem` while it's being made, with `writeText` as the fallback
  (`browser/clipboard.ts`); if both are refused, the plan downloads as a file instead. If the
  clipboard can't be read (no permission, or Safari's *Paste* button dismissed), a box opens to
  paste into by hand. Text that isn't a plan (`looksLikeBackup`) adds nothing and says to copy
  one first. Nothing changes for anyone who doesn't use it.

## Other houses, column wraps, strands and wire

Most plans are someone else's house: gear from my own plans is rarely what goes in. Porch
columns were drawn by hand as a zigzag, and the shopping list could only guess strands from feet.

* **D84. Gear from other plans folded at the bottom of the picker.** *+ New item* and
  *+ Plug in* open on the kinds of thing (your presets, then built-ins). "Your gear from other
  plans (N)" is a closed fold under them, opened with a tap, for the plan that reuses my own
  cords and splitters with their numbers. Search lists it last. Nothing about the gear itself
  changes; the CRM never shows it.
* **D85. Column wrap.** A built-in item (🏛️ "Column wrap", minis at 4″) for a porch column,
  pillar or post. Drawing it on the photo starts in 🌀 Wrap (tap the bottom, then the top), as
  does any lights item named for a column, pillar or post (`isPostWrap`). A run drawn as a wrap
  is stored as such (`wrap: true` on its path placement, kept when its points are dragged), and
  its length is the spiral round the post, not the zigzag on the photo: each half turn on the
  front is half the circumference across (π/2 × the drawn width) and the rise along
  (`wrapFactor`, about 1.4× the zigzag). An 8 ft post drawn about 1 ft across, a turn every
  1.5 ft, takes ~19 ft of lights. Runs drawn before, and any other shape, are measured as
  before. The CRM already prices a column wrap by its name (`item.column_wrap`, each).
* **D86. Strands and wire colour.** Lights items get a **Strands** field (*Strands each* when
  Qty is more than 1) for how many strands it takes, as counted at the install or planned. It is
  model-only, like notes: not in the outline, kept by text edits, copied with Duplicate.
  The shopping list buys by it: a run line where every item has strands counted becomes
  "N strands" (with the measured feet as detail); with some counted, the feet stay and the line
  notes "N strands counted on L03"; a bush by its strands instead of a net or bush; a mega tree
  by its count instead of 16. Each light line names its wire ("Mini light strings · Warm white ·
  green wire · 4″ apart"), as the photo draws it: the colour chosen under Lights, else the
  colour in the name, else green. Lines that differ only by wire are listed apart. Prices and
  bought ticks are keyed as before (the name without the wire), so none typed before is lost;
  when one line splits into two wires, the green keeps the key and the other gets its own, and a
  line bought by the strand gets a key of its own, so a price per foot is never taken per strand.
  The plan cards add "3 strands" and a wire that isn't green. No database change: the plan is
  stored as JSON, and old plans simply have no strands.

## Renaming on a phone

Renaming an item put a small box (13px text) inside the zoomed plan. iPhone Safari zooms the
page into any text box under 16px, and puts its keyboard up only when the focus happens inside
the tap, so on a phone a rename could look like nothing happened. On the photo and install tabs,
Rename only opened the details.

* **D87. Rename in a sheet on phones and off the plan tab.** On a phone (any tab), and on the
  photo and install tabs on a computer, **Rename** (and tapping the name in the selection bar,
  or double-tapping an item on the plan) opens "Rename L01": a full-size field (16px) with the
  name selected, so typing replaces it, and Save / Cancel; Enter (Done) saves. On a computer's
  plan tab nothing changes: F2, double-click or Rename edit in place. The sheet opens inside the
  tap (`flushSync`) and focuses its field in a layout effect (`Sheet`'s `focus`), so an iPhone
  puts the keyboard up at once; *Rename this plan…* opens the same way. The name is saved
  through the same path as before (`commitRename`), so the outline and undo work as they did.

## A plan you can read, wraps that look like wraps, wires you can see

A real house (four porch columns, C9 rooflines, green zip cords) showed three things: every
light on the plan was the same amber, open females took a full card each, a column wrap was a
dense zigzag, and the SPT-1 zip cords were thin green lines that vanished on grass and at
night.

* **D88. Colour by kind, small open females, tidy wraps, visible cords.**
  * *Plan colours.* Light items are coloured by what they are (`toneOf`): C9/C7 and ground
    stakes amber (as before), minis, icicles and column wraps teal (`mini`), lit bushes, nets
    and trees green (`bush`), props and anything not drawn as lights pink (`prop`); power,
    controllers and "new this year" keep theirs. Light and dark themes, the minimap and the
    SVG export use the same colours. The key shows only the colours in the plan. Typing
    "column wrap" (or pillar/post wrap) in the outline now means minis.
  * *Open females.* An open female or unused socket is a small dashed "+" (36 × 28) with its
    port label on the wire, instead of a 128 px "+ Open female" card. Its name stays for
    screen readers and on hover, and in the SVG export as a title.
  * *Column wraps.* A wrap is drawn as a smooth spiral round its post, a turn every 2.5
    widths (`wrapSpiral`), from the post found in its stored crossings (`wrapAxis`), so wraps
    drawn before look tidy too; nothing stored changes until a wrap is moved. It has two
    handles, just past the bottom and top of the post (clear of its plug and female);
    dragging one re-makes the crossings for the new post. Its length no longer depends on
    how many turns are drawn: the post's height × 2.32 (`WRAP_LENGTH_PER_FT`, a turn every
    1.5 widths, as D85), the same as D85 gave for a wrap as drawn, so lengths and the
    shopping list don't move.
  * *Cords and cables.* Zip cords drawn as runs are at least 3.2 screen px wide with a white
    edge and a dark core; cables between items have a white halo, a dark core and their
    colour, so green reads on grass, roofs and a night sky. Night still hides tags, connectors
    and cables (D71); a drawn zip cord stays.

## A strand round the corner

A real house needed one C9 strand to start on the front and carry on down the left side. With
a photo of each side, the same item drawn on both was always "the same lights again from
another angle": the shopping list took one photo's length, the bulbs on each photo were the
whole strand's, and the plug, the end female and the inline females showed on both photos.

* **D89. A run can be drawn in parts across photos.**
  * *Opt-in.* A run (lights or zip cord) drawn on two or more photos is the same lights
    again unless told otherwise, as before. Drawing an item on a photo when it is already a
    run on another asks "Is this more of the same strand, going on round the house?":
    **🔗 More of L01: add the lengths** or **Same lights again**. A redraw on a photo it was
    already on does not ask. The selected item offers **🔗 Carries on from Front** later, and
    **Not one strand** to undo it.
  * *Stored.* `parts` on the item: its photos (view ids) in order from the plug end. It is
    inside the plan as it is saved (no new table or column, so no migration in the CRM), and
    survives text edits like the other photo fields. Taking an item off a photo, making it a
    marker there, or removing the photo drops that photo from `parts` (fewer than two: gone).
  * *Lengths.* The parts' lengths add up for the plan's length, the shopping list, the plan
    card and the bulb count; they add up only once every part's photo has a scale (until
    then, no length, rather than one part's). A typed length still wins. A photo's bulb chip
    and its own shopping list count only its part. A part's tag reads "~16 of ~26 ft".
  * *Ends and females.* The plug is on the first part and the end female on the last; later
    parts draw no plug. Inline females belong to the part they are on and are numbered on
    from the parts before (`partTaps`), so adding one on the side photo after two on the
    front makes tap3. Joining keeps the females already placed on the first part; **Not one
    strand** keeps the first part's and lets the other photos spread them evenly again.
    **Swap plug and end** reverses every part and the order of the parts.
  * *Across photos.* No cable is drawn from an outlet to a later part, or to a female on
    another photo; a small tag shows where it goes instead ("L01 on Left side ↪", "↩ L01
    from Front", "L02 into C01 · Front"), and tapping it opens that photo with the item
    selected. Tags show with Wiring on, or for the selected item; never at night. An item
    whose plug goes to something only on another photo no longer draws a cable to the next
    thing up that is on this photo (it was the wrong socket); it gets the tag.

## A view from above, for the largest properties

The largest properties have runs no photo from the street takes in: a long drive, a fence line,
a row of trees along the road. Measure from above already shows them; it can now keep that view
as a photo. Most houses never need it, so it stays folded away.

* **D90. The view from above as a photo, tucked away.**
  * *Where.* Measure from above → **Big property? Use this view as a photo** (closed, under the
    runs) → **📸 Use this view as a photo**. What the map shows is what the photo covers; it
    opens as a new photo, "From above", with the Measure step already done.
  * *Which photos.* Only sets that may be copied and kept: the State of Indiana's (CC0) and
    USGS's (public domain) (`canKeep`). Esri grants tracing by hand, not keeping its imagery
    (D66), so on Esri the section says so and offers the State's photo instead. The CRM has no
    Measure from above (`features.aerial`), so this is Plug & Glow only.
  * *How.* `snapshotPlan` (pure) works out the photo: as sharp as the set's own pixels allow,
    never smaller than on screen, at most 2048 px on its longer side (the same as a camera
    photo), which pictures to draw where (Indiana's 1024 px pictures, one per 4 × 4 tiles), and
    its scale. `browser/aerialSnapshot.ts` fetches them (both servers send CORS headers; six at
    a time, each asked again twice if it hangs or fails), draws them into one JPEG and puts the
    credit, the photo's date and "north is up" along the bottom. Nothing goes anywhere but the
    imagery server, as when looking at the map.
  * *Scale.* Feet per pixel come from the ground across the photo's middle, by the same
    distance maths as the runs measured on the map (`distanceMetres`), so a length drawn on
    the photo matches one measured there. It is stored as the photo's `feetPerPx`, as if it
    had been measured, so everything that reads a photo's scale works unchanged, and Measure
    on it can still replace it. Straight down, there is no perspective: one scale fits the
    whole photo, house or yard.
  * *Also fixed.* A new photo's id now has a random part as well as the time, so two photos
    added in the same millisecond (as in a test with the clock held still) can't share one.

## The install sheet on the side of the tote

The install sheet was written for the person planning. On install day it is taped to the tote
and read by whoever opens it, often not the person who made the plan: they know "C9 garage
run", not "L02". So the sheet leads with names, fits on one sideways page, and carries what
only the owner knows (the gate code, the GFCI) and a photo of how it should look.

* **D91. The tote page, names first.**
  * *Names first, codes kept.* Steps, labels, bin labels and the selected item's tag on the
    photo lead with the name; the code follows, small or in brackets: "Plug C9 garage run
    (L02) into the end of C9 roofline run (L01)." Codes are not renamed or renumbered: they are
    what ties a printed label, the photo, the plan and the outline together, they never get
    reused, and gear shares them across plans. An item with no name is called by its code.
    The story goes with the item ("(L02, 2nd story)"), so it reads the same in a sentence.
  * *A step tree.* `installSteps` also says where each step sits: `depth`, `parentId`, `port`
    ("end", "tap 2", "socket 2", "DMX"), `group` (the outlet it hangs off) and `name`. The tote
    page draws the tree from these; install mode, the CRM's job tasks and its take-down
    checklist keep using the sentence (`text`). Something not plugged in yet now comes last
    together with whatever plugs into it, instead of its children appearing under the outlet
    before it. Take down runs the same steps backwards; the outlets are not steps (they
    stay), so the tote page heads each group with its outlet.
  * *The tote page* is the install sheet's default layout (`layout: 'tote'`, remembered with
    the other choices); **Full pages** is the sheet as it was, with what to buy and the plan
    diagram. It prints sideways (`@page { size: landscape }`, only while the tote page is
    open, so the full pages keep the printer's way round), the plan's name big, who and
    where, the pictures and notes on the left, the steps on the right in one or two columns
    by length. Without pictures the steps take the whole width (three columns past 48). The
    step numbers are the same numbers as the badges on the photo.
  * *Kept with the plan, not in the outline.* `Display.sheet` holds who and where, notes, and
    your photo of it lit up (`photo: { photoId, width, height }`). They are typed in on the
    sheet and saved when you leave the box (one undo step), carried through every outline
    edit (`buildDisplay`), copied for next year, synced and backed up like any other part of
    the plan; nothing is stored when all three are empty. No database change: the CRM keeps a
    plan's JSON whole (its schema passes unknown fields through).
  * *The lit-up photo* is stored like the plan's other photos. One helper, `planPhotoIds`,
    now lists every photo a plan uses (its photo views and this one), and backups, plan
    copies, import, sync and the clean-up of unused photos all ask it, so the photo travels
    with the plan and is never cleaned up while in use. `renamePhotos` re-points both when a
    host stores a photo under a new id. Adding one is a host feature (`features.sheetPhoto`):
    on in Plug & Glow, off when absent, so the CRM decides when it syncs.
  * *Labels.* The big line is the length, place or name (as before, it was the second line);
    under it, small, the name and the code (`detail`). Label-maker text is "Garage peak · L02".
    Where it plugs in names the thing ("into Kasa 2-port smart plug left"). The install step
    number is an option, off by default: it changes when the plan does, while a label on a
    cord is meant to last.
  * *Zip-tie marks* are unchanged and still off by default; with them off nothing about ties
    appears on the tote page.

* **D92. When it does not fit on one page.**
  * *One page or more pages* (the tote page's own switch, remembered). **One page** is D91's
    page: the steps shrink (two columns beside the photos, three across the page without
    them) to fit. **More pages** puts the photos, notes and bins on the first page, the one
    taped to the tote, with "Plug in: 72 steps from 8 outlets, starting on the next page", and
    the steps on the pages after it, in two columns at full size, under a line with the plan's
    name and who and where so a loose page still says which house it is.
  * *When to suggest it.* Measured from printed PDFs: one sideways page holds about 46 rows of
    steps beside the photos and about 68 across the page (an outlet heading counts as a row).
    Past that the sheet says "A long plan (72 steps): it may not fit on one page…" with **Use
    more pages**. It is a suggestion; one page stays the default and can still be printed, and
    then runs onto a second page as before. Dense rows were also tightened, and without photos
    the notes now sit above the steps, so a blank notes box no longer goes to a page of its own.
  * *What others do (checked December 2026).* Installer business software (Jobber, RealGreen,
    Service Autopilot, QuoteIQ, BrightWrx) is about the season around the job: quotes,
    routes, crews, scheduling. The crew's paper is a day's route sheet (the stops, bulb and bin
    counts, access notes); the house's design, photos and storage bin live on the customer
    record. Design apps (Holiday Lights Pro, Bright Home Designer, LumiSketch, Jolly Lights
    Professional) draw the lights on a photo of the house to sell the job, and stop there.
    Show software (xLights, Light-O-Rama) prints or exports a "hookup list" of what plugs into
    each controller port; Light-O-Rama users ask for it grouped by controller because the flat
    list runs to pages. Storage advice is the same everywhere: number the bins (so a missing
    one shows), label the top and two sides, say what is in it and where it goes, and a photo
    or QR code of what is inside. None of them prints a per-house plug-in order taped to the
    tote, so the tote page stays our own; the notes (access), counts on the cover and bins
    match what the route sheets carry, and the tree by outlet is the hookup list grouped the
    way those users ask for.

## Names that say where, and a lit-up picture without extra work

The tote page leads with names (D91), so two things called "C9 roofline run" read the same
on paper. A preset's name says what a thing is; on install day you want where it goes. And
the lit-up photo was one more thing to remember to take.

* **D93. Names that say where.**
  * *One tap after drawing.* While a run, light, prop or outlet still has its preset's name,
    or shares its name with something else in the plan, the selected-item bar asks **Where?**
    with a row of places for its kind: outlets (Front porch, Garage, Left side…), roof runs
    (Front eave, Upper eave, Garage, Peak, gables, Porch roof, Windows), wraps (Left column,
    Porch post, Lamp post), bushes and nets (Left bush, Front bushes, Hedge), stakes and
    ground lights (Walk, Driveway, Front bed, Fence), props (Front yard, Porch, Door…), and
    **Other…** for the rename sheet. One tap names it "Garage C9"; a second "Garage C9" is
    "Garage C9 2". Once it has a name of its own the row goes; the rename sheet keeps the
    same places as chips under the name, so a place can be changed later ("Garage C9" →
    "Peak C9"). Gear (cords, splitters, plugs) is named by what it is and gets no row.
  * *The place goes in front of a short word for the thing* ("C9", "C9 stringer", "net
    lights", "wrap", "outlet"), or in front of your own name for it ("Porch Inflatable
    snowman"). A name that already starts with a place, or "Place ·", has it swapped.
  * *Words that decide what a thing is are kept.* Some behaviour still reads the name: a
    stringer (sockets on SPT-1), a net or bush drawn as an area, a mega tree, a column wrap
    drawn as a spiral, where zip ties go. A place name is checked against all of these; if
    the short name would change any of them, the place is put in front of the whole old name
    instead ("Garage · C9 stringer"). Codes do not change.
  * *Shared names on the sheet.* The install sheet says when names are shared ("6 things share
    a name ("C9 roofline run" ×2, …)") with **Name them**: one list of those items, each with
    its place chips and a box to type in, renamed in place (each rename is one undo step),
    and "✓ Every name is different now." when done. It is a note, not a block: the sheet
    still prints, codes in brackets still tell them apart.

* **D94. The house's info and a lit-up picture, from what is already there.**
  * *A host can fill in the sheet* (`DisplayBackend.sheetDefaults()`, optional): who and where,
    notes with a label each ("Access", "Power"), a photo of the finished lights, and where to
    change them. The sheet shows them while its own boxes are empty: who and where as the
    line under the title and as the box's placeholder, the notes under your own, and "From the
    house (change them on the customer's page): …" under the boxes. Nothing is copied into
    the plan: what you type on the sheet wins, and the house's notes stay the house's. Plug &
    Glow has no host and shows nothing new.
  * *The lit-up picture, without taking one.* Your own photo of it lit up comes first (D91);
    else the host's photo of the finished lights, with that caption; else the plan's own
    **night preview** (the photo with the most lights placed on it, drawn dark with the lights
    glowing, at the night level last used on the photo tab), captioned "Night preview" so it
    is not taken for a real photo. The sheet says which it is using under the photo button.
    The Include box names it ("Night preview (lit up)" or "Photo of the finished lights") and
    it can be left off as before.
  * *The step tree is its own module* (`ui/StepTree.tsx`), so a host can print the same
    plug-in order elsewhere (the CRM's bin sheet). Loose items that follow one another now
    share one "Not plugged in yet in the plan" heading.


## Small fixes and a nicer look

Install day reads off the tote page (D91); the Install tab and the pickers still looked like
an earlier version of the app. And a few rough edges: a ⋯ menu stayed open until you tapped
⋯ again, the Next button said "✓ L02 is up", and on a phone the photo shared its screen with
a key, tips and a header crowded by buttons.

* **D95. Menus close when you are done with them.** Every ⋯ menu and export menu (a
  `<details>` in the page) closes on a tap anywhere outside it, and on <kbd>Escape</kbd>
  (focus goes back to its ⋯). A tap inside, on a sub-heading, keeps it open. One listener for
  the whole app (`ui/menus.ts`), so the CRM's editor gets it through the sync. Escape that
  closes a menu does not also close the sheet or selection under it.

* **D96. The Install tab looks like the tote page.** Put up and Take down are the same tree
  as the sheet (`StepWhat`, `groupHead` from `ui/StepTree.tsx`): one line a step, the step
  number in a round badge (blue for the next one), the name in bold, the code small,
  indented under what it plugs into with └, sockets and zip-tie dots after it; Take down groups
  by outlet with a heading. The full sentence ("Plug C9 roofline run (L01) into green cord
  (C01).") is what a screen reader hears and the checkbox's name, with "Marked with 2 red
  ties." where marks are on. The Next card still shows the sentence. The Next button uses the
  name: "✓ Front porch outlet is up" / "✓ Dukane 8120WIA is packed" (also on the photo's
  install bar). The steps, ticks and what they save do not change.

* **D97. More room for the photo on a phone.**
  * *The key (Plug, Open, In use) is shown once.* It folds itself after a few seconds as
    before, and now that is remembered, as if you had closed it; the **?** on the photo brings it back.
  * *A shorter tip*: "Measure to count bulbs" on a phone ("Measure the photo…" on a computer).
  * *The header gives the plan's name the room.* On a phone, **New** moves into the plan list
    as its last line, "＋ New plan…"; picking it asks for a name as New did and the list goes
    back to the open plan.

* **D98. Drawn icons, and smaller picker cards.** The built-in kinds (outlet, smart plug,
  timer, cords, splitters, C9, minis, icicles, nets, wraps, trees, stakes, props, inflatables,
  projectors, speakers…) are drawn as small line icons in one style (`ui/PresetIcon.tsx`):
  dark lines that follow the theme, one colour each for power (blue), C9s (amber), minis and
  nets (teal), trees and bushes (green), props (pink). They are used in the pickers, the
  photo's add and draw sheets, the draw-lights row and the plan's suggestions. An item you
  gave an icon of your own keeps it; a kind with no drawing keeps its emoji. Plans, the text
  outline and every export still store and print the emoji, so nothing saved changes. On a
  phone the picker shows four cards a row (smaller names, no hint line).



## Red outlets, one C9 item, one order on the sheet

Three changes from using it: outlets did not stand out on the Plan tab, the picker had two
C9 items that did the same job, and the install sheet's Put up / Take down choice was never
used, because the tote page hangs on the tote and is read both ways.

* **D99. Outlets in red on the Plan tab.** An outlet's box has a red fill and outline
  ("Outlets" in the key), so every run's starting point is easy to find. Cords, splitters,
  smart plugs and timers stay blue ("Cords and plugs"); the tab and the background do not
  change. Night mode has its own darker red. The printed and SVG diagram use the same red.

* **D100. One C9 item: the C9 stringer.** The picker, the draw-lights row on the photo and the
  plan's suggestions offer only **C9 stringer** (SPT-1 wire with sockets, cut to length, bulbs
  separate); "C9 roofline run", "roofline", "eaves" and "gutter" still find it in search.
  Nothing saved changes: a plan that already has a pre-made "C9 roofline run" keeps it, it is
  still counted as a string on the shopping list, and typing "C9 roofline run" in the outline
  still makes a C9. Place names say what it is: "Garage C9 stringer".

* **D101. The install sheet has one order.** The tote page and the full pages no longer ask
  Put up or Take down: the steps always read in plug-in order ("Plug in, in this order"),
  which is the same list backwards for taking down. Zip-tie marks, when you use them, show on
  the sheet's picture and beside each step either way; with marks off nothing is added. A
  sheet saved with "Take down" picked opens in plug-in order. The Install tab keeps its own
  Put up and Take down.

## Females where they really are, one menu for an item, more room

From a careful pass over every step and option. Most light strings have one female, at the
end. The panel for a selected item had grown into a wall of buttons. Phones were losing room
to strips and tips that could wait.

* **D102. Inline females only on zip cord, C9 rooflines and stake lights.** These are the
  items whose wire really takes a female anywhere along it: SPT-1 zip cord, the C9 stringer,
  and ground stake / pathway lights. Mini lights, column wraps, icicles, nets, bush wraps and
  trees have one female, at the end. Their details show "Female at the end" and nothing to add.
  Once that end female is in use, "+ Plug in" asks "Plug into L01?" and offers two ways: plug
  into the item before it (its parent) instead, or put a splitter on the end. A splitter on the
  end moves what was there onto the splitter, so nothing is unplugged. On the photo, "+ Female"
  only appears for the three kinds that take one. Saved plans keep what they have: a mini that
  already had inline taps keeps them, shown as "N inline from before" with a − to take one off;
  no more can be added. Multi-outlet cords keep their own "Outlets along the cord".

* **D103. One menu for an item, and a slimmer bar and details.** The same menu opens three
  ways: right-click on a computer, press and hold for about half a second on a phone (with a
  buzz where the phone can, shown as a sheet from the bottom), or the ⋯ button in the bar. It
  works on Plan items, photo strands and markers, open females and sockets, the plan's empty
  space (+ Outlet, Find, Fit, Fold all, Undo) and an empty spot on the photo ("+ Add item or
  lights here" starts right where you held). Moving your finger instead of holding still drags
  or pans as before, and while drawing, a hold stays the magnifier. The lift that ends a hold
  never picks a menu item. The selection bar is three buttons and ⋯: "+ Plug in", the one
  action that fits the moment (draw it, plug in nearby, + Female, add beside), and the menu.
  Everything else (rename, duplicate, move, fold, installed, needs fixing, unplug, save as
  preset, print a label, delete) is in the menu, with its keyboard shortcut shown on a
  computer. Details have a fixed order: the basics (quantity, length, strands, sockets,
  females, outlet place), then status, then "Bulbs and look" folded with a one-line summary
  ("Warm white · 4″ · green wire"), then More details folded, with Kind inside it. The name is
  edited from the bar, so there is no second Name box. On a phone the details sheet opens at
  half height.

* **D104. More room on screen.** On a computer the strip of items to drag onto sockets is
  folded behind a "Drag items" button on the Plan toolbar (remembered once opened). On a phone,
  while something is selected on the photo, the "Add item / Draw lights / Place from plan" row
  and the step guide step aside for the item's bar; the step guide is one line ("1/4", its
  button, Skip, ✕); "Tap what L02 plugs into" is one short line over the photo. Only one tip
  shows at a time: the plug key first, then "Measure to count bulbs". The Plan opens with the
  first outlet below the toolbar instead of under it (phones open in the top-to-bottom layout
  already). Watts and rated amps in More details only show where the load check is on (the
  CRM); the standalone app has no watts.

* **D105. The photo and the map stop when the mouse button is up.** On a computer the photo
  (and the aerial map) could keep following the mouse with no button held, as if stuck
  scrolling. This happened after a press whose release never reached the page: a right-click
  that opened the menu (for example to add a female), the wheel button starting Windows'
  autoscroll, or a drag that ended in another window. Now only the main mouse button presses,
  pans and drags. A right-click opens the menu and nothing else; the wheel button over the
  photo or map does nothing. A mouse move with no button held ends any press still under way,
  without counting it as a tap, and so does a lost pointer capture. On phones the only change:
  a touch the browser cancels no longer counts as a tap.

* **D106. A picky pass over every tab and sheet.** Each screen was looked at on a phone and a
  computer, and what read wrong was fixed. Bugs: a run with Qty 2 shows "42 bulbs each" on its
  photo tag (the shopping list already counted both); the plan card's "15 A breaker" follows the
  watts setting like the details do; a message never covers an open sheet (under text, help,
  the item menu or details it waits, Undo and all, until they close) or the photo's bottom bar; tags near the photo's edge stay inside it; the photo's details panel has photo tips; the
  help key lists every color the plan uses (it shares one list with the Plan's key). Words: "plan"
  everywhere, never "display"; US spelling (color, favorites); "40 items · 34 plugged in · 3
  signal links" the same in the header and the panel; check boxes in the item menu look like
  check boxes; a set scale shows green. Phones: the theme switch, Wiring, Measure and Install
  mode live in the ⋯ menus; the photo's tool row fades at its edge; "From plan"; help shows touch
  gestures instead of keys. Photo: zip-tie dots sit on the selected run's tag; run tags hide while
  measuring; Measure has a title and Done; install mode's button says Exit; Place from plan says
  which other photo an item is on; "+ Another into S01"; "Light a bush" only for lights that wrap
  one (not C9 stringers or pathway lights); Tote is under Boxes in the picker; undo and redo stay
  solid over the photo. Plan: the color key folds (closed on a phone at first, remembered); tall
  plans open at their top; the drag strip's ✕ is flush; Find has one clear button; details say
  what Qty means for a drawn run, and fields no longer look disabled. Install: Show and Fix are
  labelled on a computer, the column is wider, and the phone's tools fit one row. Menu and
  sheets: Edit as text… is its own menu item; "Device list for other apps"; the shopping list asks
  for prices instead of showing $0.00; gear says "Only clashes" and drops the plan column for one
  plan; a copy of the example drops "(example)"; print sheets have a short title with the plan's
  name under it; Delete points at Back up in the header.

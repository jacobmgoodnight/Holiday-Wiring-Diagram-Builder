# Plug & Glow

*Plan the lights. Plan the power.* (Formerly Wiring Sketchpad; repository: Holiday Wiring Diagram Builder.) **[Open the app](https://jacobmgoodnight.github.io/Holiday-Wiring-Diagram-Builder/)**

Fast, local-first planner for holiday display power wiring (Christmas and Halloween): tap
to build what plugs into what, see it as a clean diagram and on a photo of your house, then
install and tear it down from a checklist.

> **Planning aid only**, not an electrical inspection.

**Status: all phases complete except Phase 3 (load checks), deferred.** Build a plan by
typing or tapping, see it on a photo of your house with glowing lights, install and tear it
down from the Install tab, copy it for next year, print labels, and back it all up. See [PLAN.md](PLAN.md) for the architecture,
data model, phases and the decisions that need your review.

## Using it

* **Tap to build:** "+" on any item, or tap an "Unused socket", then pick an icon. The picker
  suggests what fits there (gear under outlets, "Another Spotlight" when filling a splitter).
  The item appears already plugged in.
* **Selected item:** a bar of one-tap actions: **+ Plug in**, **+ Into S01** (another item
  next to it), **Duplicate**, **Rename**, **Move…**, **Fold**, **Delete**. Details (kind, qty,
  length, status, tags, notes) are in the panel on the right, or under **Details** on a phone.
  **Rename** edits the name in place on a computer's plan; on a phone, and on the photo and
  install tabs, it opens a sheet with the name ready to type over (keyboard up).
* **Where?** While a light, prop or outlet still has its preset's name, or shares its name, the
  bar offers places to tap: **Garage** names a C9 run "Garage C9", the next "Garage C9 2";
  **Other…** opens Rename. The rename sheet has the same places, to change one later. Words
  that make a thing what it is (stringer, net, bush, column) are kept.
* **Keyboard (computer):** select an item, then <kbd>Tab</kbd> plug something in,
  <kbd>Enter</kbd> add another next to it, <kbd>Ctrl/⌘ D</kbd> duplicate, <kbd>F2</kbd> or
  double-click rename, arrows move around, <kbd>Space</kbd> fold, <kbd>Delete</kbd> remove,
  <kbd>/</kbd> find. **Colors and shortcuts** lists them all.
* **Colours by kind:** C9s and ground stakes amber, minis, icicles and column wraps teal,
  bushes, nets and trees green, props (and anything else) pink, power blue. The key in the
  corner shows only the colours the plan uses. An open female or unused socket is a small
  dashed **+** with its port beside it ("end", "tap 2"): tap it to plug something in there.
* **Find** (🔍 or <kbd>/</kbd>): jump to any item by ID, name, tag or storage spot, even on
  another outlet. **Fold** a branch to hide what is plugged into it; folds are remembered
  on this device. Exports always show everything.
* **One menu for an item** (D103): right-click it on a computer, press and hold it on a
  phone (about half a second), or tap ⋯ in its bar. It has everything you can do to it:
  rename, duplicate, move, fold, installed, needs fixing, unplug, save as preset, print a
  label, delete. Right-click or hold an open female, the plan's empty space or an empty spot
  on the photo for what fits there. The bar itself keeps three buttons: **+ Plug in**, the
  next thing to do, and ⋯.
* **Re-plug:** select an item → ⋯ → **Move…** → tap the new socket. On a computer you can
  also drag it, or open **Drag items** on the Plan toolbar and drag a preset onto a socket.
* **Undo** with ↶, Ctrl/Cmd+Z, or the Undo button on the message after a change.
* **Tabs: Photo, Plan, Install.** The app opens on Photo the first time, then on the tab you
  used last.
* **Photo**: a new photo shows the steps (Measure → Outlets → Lights → Plug in)
  with a button for the next one; "+ Add item" starts with an outlet or measuring. ↶ ↷ undo
  and redo on the photo. Add a photo of your house (or the sample house), draw light runs
  along the roofline, drop items where they go, and press 🌙 Night to preview. Measure a
  known length once and every run shows its feet and bulb count.
  * **🌙 Night** is a preview of the finished display: a blue-hour sky over the photo and
    every bulb glowing; no tags, cables or connectors. A **🌆 ━━●━━ 🌙** slider on the photo
    goes from dusk (the sky still blue, the house easy to see) to full night (the lights carry
    the picture); it is remembered on this device. 📸 Save picture uses the same look and
    darkness. It is kept simple on purpose, so phones stay smooth.
  * **The photo stays tidy** (phone or computer): strand tags show just the ID (tap a strand
    for its feet and bulbs, or zoom well in), a cord too short says "C06 ⚠", and the plug key
    folds to a small "?" after a few seconds.
  * **+ Plug in** on a selected item puts the new item on the photo with its cord drawn
    from that item. Something added with **+ Add item** asks what it plugs into right away.
    Cables take the colour of the cord in between (and name it, "C01"); they attach at the
    end female or the nearest point of a light run. Cables and zip cords are drawn thick, with
    a light edge and a dark core, so a green cord shows on grass, a roof or a night sky.
  * **Drawing helpers** (off unless you turn them on; small 🧲 and ✨ buttons at the end of
    the drawing bar, remembered). Tapping the points yourself is the most precise.
  * **🧲 Follow edges**: tap the roof's corners (eaves and
    peak) and the run lands on the roof edge between them, even if your taps are a little
    off. It ends on the edge nearest each tap (at the corner when you tap beside it), stays on
    one edge instead of hopping between the drip edge and the trim board, draws straight roof
    edges as straight lines, and keeps your line where the photo has no clear edge. "Undo
    point" takes back a traced stretch.
  * **✨ Suggest edges** (while drawing a run): the roof's long straight edges
    (slopes, peaks, ridges, gutters) show as dashed lines with a **+** in the middle. Tap +
    and the whole edge is added to the run, carrying on from where it ends; "Undo point"
    takes it back. Edges you have already drawn on that photo stop being suggested. Edges
    with sky above them (the roof's outline) come first.
  * **Shapes** (while drawing): **▭ Outline** a window or door from two corners, **⌒ Arch**
    from three taps, **🌀 Wrap** a post or trunk, and a **Mega tree** fans its strands from
    the top.
  * **Phones**: press and hold to get a magnifier, and the point lands where you let go.
    While you draw or place, the photo gets the whole screen.
  * **Several photos** (front, back, sides): rename each from the photo's ⋯ menu; the
    shopping list can show everything or just what one photo needs (its items and the cords
    and gear feeding them).
  * **Round the corner**: a strand that goes on round the house can be drawn in parts, one
    on each photo. Draw it on the next photo (Place from plan) and answer **🔗 More of L01**:
    its parts' lengths add up ("~16 of ~26 ft"), its plug is on the first photo and its end
    female on the last, and its females are numbered along it. Small tags where it goes on
    ("L01 on Left side ↪") open the other photo. Answer **Same lights again** when the photos
    just show the same lights from another side (the default), and **Not one strand** undoes
    it. Something that plugs in on another photo gets a tag too, instead of a cable.
  * **Draw lights**: pick a style, tap along the house, and set **bulb colours, spacing**
    (C9/C7 and ground stakes 12″ by default, minis 4″), **wire colour** and **Smooth
    curves** (rounded corners, on by default for ground stakes) while you draw. Bulbs are
    drawn as C9 glass, minis, stakes or icicle drops at real spacing.
  * **On bushes and trees**: net lights or a mini-light wrap; tap around the bush.
  * **End to end**: start drawing on the open female at the end of a strand (✓ Plugs into
    L01 end) and the new strand plugs into it. If a strand starts a gap away, plugging it
    in adds a green extension cord sized to the next common length (6, 9, 15, 25, 40, 50,
    100 ft) once the photo is measured. Turn that off in the photo's ⋯ menu.
  * **SPT-1 zip cord**: draw it along the beds or the eaves, past what it feeds. Females go
    where things plug in: tap the cord (or "+ Plug in" on it) and a vampire female is
    spliced in where the item is nearest; anything within 4 ft needs no extension cord. A
    selected zip cord offers **🔌 Plug in N nearby** to plug in every unplugged item along it
    in one tap (drawing one says when there are some). It starts with just the end female.
    Green or white: pick **SPT-1 zip cord (white)** (for white trim and gutters), or change
    any cord's **Colour** in its details. The shopping list buys each colour on its own.
  * **Inline females** (zip cord, C9 rooflines and stake lights only, D102): select one →
    **+ Female** and tap where it goes. Mini lights, column wraps, icicles, nets, bush wraps
    and trees have one female, at the end; when it is in use, "+ Plug in" offers the item
    before it or a splitter on the end. Drag a female to slide it; tap an open one to plug a strand or a new
    item into it (or remove it). Females keep what is plugged into them when renumbered.
  * **Light lines stay put**: dragging on a strand, zip cord or bush pans the photo (and two
    fingers zoom) instead of moving it, so a pan never shifts a line by accident. Tap it to
    select it; then drag its points one at a time, or use **Redraw on photo**. Markers
    (outlets, inflatables, props) still drag to move.
  * **📸 Save picture**: the photo with its lights drawn on, day or night, as a JPEG to keep
    or (on a phone) share. Lights only for family; add items, labels and cords for whoever
    helps install.
  * New lights start with the **look you last chose** for that kind (C9s stay red if you
    made them red); "Use this look on all" in an item's details makes them all match.
  * **Plugs and females** (Wiring on): every strand shows its **plug (male)** end, a dark plug
    with prongs pointing off the end, and its **females**: white with a green ring when open,
    dark green when something is plugged in. Where one strand plugs straight into the next
    (end to end) they show as one joined connector. A key in the corner explains them (✕ hides
    it). The selected strand labels its ends ("plug", "open", "→ L02") and small arrows show
    which way power flows.
  * **Items too** (inflatables, props, splitters, timers: Halloween is mostly these): each has
    a small plug beside it, ringed amber while it isn't plugged into anything. Drag it onto an
    outlet, a splitter or an extension cord. Splitters, smart plugs and cords show how many
    outlets are free ("2 free", "full"), and a full one says so instead of taking the plug.
  * **💡 Bulbs**: the photo's corner shows how many bulbs are on it, and the counts at the top
    the whole plan's, from each strand's length (typed, or measured on the photo) and spacing,
    the same count as the shopping list.
  * **Drag a plug** onto an outlet, a splitter or an open female to plug that strand in (the
    target rings green and says "Plug into L02 end", with the distance once the photo is
    measured; a cord is added if it doesn't reach). **Tap a plug** to choose what it plugs into
    instead. While you choose, open females pulse.
  * **⇄ Swap plug and end** flips which end of a run is the plug (male) end.
  * **C9 stringer**: the one C9 item for rooflines: wire with sockets, cut to length, with
    bulbs, plugs and females bought separately. The shopping list counts the spool, bulbs by
    colour and plugs. A plan that already has a pre-made "C9 roofline run" keeps it, and it
    is still counted as strings.
  * **🏛️ Column wrap**: minis spiralled up a porch column or post. It starts in **🌀 Wrap**
    (tap the bottom, then the top) and is drawn as a tidy spiral; drag the handles just past
    its bottom and top to fit the post. Its length is the lights round the post (an 8 ft post
    about 1 ft across takes ~19 ft), not the line drawn on the photo.
  * **Measure** several things: they are combined into one scale and the photo says how well
    they agree (a big difference usually means they are at different distances).
  * **Measure** offers common sizes: double garage door 16 ft, single 8–9 ft, front door
    3 ft wide and 6 ft 8 in tall, a window often 3 ft (they vary from 2 to 4 ft). Lengths
    from a photo are estimates: things nearer or farther than what you measured scale
    differently, so measure before you buy.
  * **House and yard scales**: when measuring, say whether the thing is **On the house** or
    **In the yard** (a sidewalk square, the front walk, a driveway, a car). Things on the
    ground nearer the camera look bigger, so two yard measurements at different distances
    give a yard scale that follows the depth ("✓ The yard scale follows the depth"). Stake
    lights, bushes and cords across the lawn use the yard scale, the roofline the house
    scale, chosen by where each item sits; an item's details can pick either (Photo lengths
    use).
  * **🗺 Google Maps** (in Measure): the simplest way to a steady scale. **Open Google Maps**
    opens it in satellite view (at the house, once Measure from above has found it); measure a
    long roof edge there with Google's own **Measure distance** (phone: press and hold one end,
    tap the pin's name, Measure distance, move to the other end; computer: right-click, Measure
    distance). Type what it is and its length ("Front eave", 42.3 ft) and **Add**. Then tap both
    ends of the same edge on your photo and pick its name. The lengths are kept with the plan.
    Typing Google's measurement in is fine by its terms; copying its imagery into the app is not.
    To skip typing: copy the measurement (computer: select it; iPhone: screenshot it, open the
    screenshot, press and hold the number, Copy) and tap **📋 Paste**; pasting "Total distance:
    42.30 ft (12.89 m)" anywhere in the form keeps just the feet. Google Maps doesn't let other
    apps read its measurements, so a copy is as automatic as it gets.
  * **🛰 Measure from above** (the photo's ⋯ menu, or the link in the Google Maps panel): measure the roof on a
    public aerial photo, then use those lengths as the photo's scale. Find the house by its
    address, or tap **📍 I'm at the house**. Tap along a roof edge, corner to corner (or line
    up the crosshair and tap **+ Point**), then **Finish run**: name it and say whether it is a
    **level edge** (eaves, gutters: true length from above), a **sloped edge** (a gable: pick
    the pitch, 6/12 adds 12%) or a **garden bed** (its corners: the distance around and the
    area inside). Back on the photo, **Measure**, draw a line along the same edge and tap its
    name under *Measured from above*: a 40 ft eave gives a much steadier scale than a 3 ft
    door. The runs are saved with the display and kept by Copy for next year.
    **🗺 Google Maps ↗** (next to *Find the house*) opens Google Maps in satellite view on the spot
    the map shows, for its own Measure distance. **Measured in Google Maps or with a tape? Add it
    here** (under the runs): add a length you measured another way, a garage door you taped or an
    edge from Google Maps, by typing or 📋 pasting it. It joins the same list as Measure's Google
    Maps panel and is offered on the photo with the runs ("Garage door (measured) 16 ft").
    * Photos: public photos lag new building, so the app asks each set how old its photo of
      the house is, opens the newest, and lists them all with their dates at the top:
      **Esri** (satellite and aerial, often the newest in growing suburbs; about 1 ft a
      pixel), the **State of Indiana's** (3 to 6 inch, CC0; each third of the state is flown
      every 3 years, so up to 3 years old: much of Hancock County is from 2022), **Indiana
      counties 2024** (3 inch, where a county had one flown) and **USGS** (rough). A photo two
      or more years old says so: a house built since won't be on it, so tape the front wall
      along the ground and type that length in Measure instead. Google's imagery is not used:
      its terms forbid measuring on it and keeping the lengths. Esri allows tracing features
      by hand from its imagery; it is credited on the map.
    * **Big property? Use this view as a photo** (folded away under the runs, for the largest
      properties only): what the map shows becomes a photo in the plan, straight down, north
      up and already to scale, for a long drive, a fence line or a row of trees that no photo
      from the street takes in. Draw on it like any photo. Only the State's and USGS's photos
      can be kept like this (they are free to copy); Esri's can be measured on, not kept, so
      it offers the State's instead. The photo carries its credit and date along the bottom.
    * New streets are often not in the Census address list yet: tap **I'm at the house**, or
      type an older street nearby and move the map.
    * Privacy: the address you type goes only to the US Census Bureau's public lookup (its
      answer runs in a sealed-off frame that cannot see your plans); "I'm at the house"
      stays on your device; the photo services (Esri, the State, USGS) see which area is
      being viewed and asked about, like any map. Nothing else leaves your device.
    * Estimates: aerial photos are never perfectly straight down, so check on site before
      cutting lights to length.
* **Christmas runs**: an **SPT-1 zip cord**, **C9 stringer** or stake lights can have inline
  females (vampire plugs) plus one at the end; other light strings have just the end one. Set them in the details (Females on this run); plug
  into "tap 1", "tap 2"… or "end". Outlets have a **Location** (Front porch, Left side…)
  that shows on the diagram.
* **Install** tab: **Put up** lists the plug-in order as a tree, like the tote page: one line
  a step, the name in bold, its code small, indented under what it plugs into, with big boxes
  to tick and the next one up top ("✓ Front porch outlet is up"); **Take down** runs it backwards, from the far
  end back to the wall, with where each thing is stored. For everything or one photo. Ticks
  update the same plan. The screen stays on while it is open. Shortcuts: tick off on the
  photo (**✅ Install mode**), print the install sheet, print the plan diagram.
  * **🔧 Needs fixing** (Take down, or an item's details): flag a strand with bulbs out or
    a cracked plug, with a note ("3 bulbs out"). It shows on the item, in Put up, on the
    photo, first on the shopping list (**Fix or replace**) and in the Excel sheet, and it
    carries into next year until you untick it.
  * **Pack**: storage bins from each item's storage spot. Pick a bin per item (or "New
    bin…"), **Put all N in** one bin, rename a bin, tick things as packed, and search
    **Where is** ("wreath" → L02 Wreath → 📦 Cords and wreath). Take down says where each
    thing goes. **🖨 Bin labels** prints one big label per bin listing what is in it (4 or 2
    per page), with each item's zip ties when those marks are on.
* **Install sheet** (Install tab, ⋯ menu, or the photo's ⋯): prints or saves as PDF.
  * **Tote page** (the default): one sideways page to tape to the long side of the tote. The
    plan's name big, **who and where** ("Smith house · 12 Example St"), **your own photo of it lit
    up** and the photo with numbered items, the steps as a tree outlet by outlet (each thing
    under what it plugs into, names first and codes small, "its end", "tap 2", "socket 1"),
    **notes** (gate code, which outlet is GFCI, where the timer is; a ruled box to write on
    when there are none), and what is in which bin. Who and where, notes and the photo are
    typed in on the sheet and kept with the plan (and copied for next year); the outline does
    not change. The sheet opens in plug-in order. Check **Takedown order** for the reverse
    checklist, packed status, tote destinations and matching photo numbers. Outlets stay in place.
    The supply strip counts ties by color, including both ends of each cord and every copy.
    Review flagged repairs and missing colors before heading out.
  * **One page or more pages**: a long plan shrinks to fit one page, or, with **More pages**,
    the photos and notes go on the first page (the one for the tote) and the steps follow in
    bigger print. The sheet suggests it when a plan has more steps than one page holds.
  * **Full pages**: the photos, the steps in sentences, notes, what to buy and the plan
    diagram. Leave out what you do not need (no shopping list when you already have
    everything); the choices, and which layout, are remembered.
  * Steps read names first, the code in brackets: "Plug C9 garage run (L02) into the end of
    C9 roofline run (L01)." The numbers match the numbered badges on the photo.
  * **Same names:** when two things share a name ("C9 roofline run" ×2) the sheet says so;
    **Name them** lists them with places to tap, so each step says which one.
  * **The lit-up picture** is your own photo; without one, the plan's **night preview** (the
    photo with the most lights on it, drawn at night), captioned so. In the CRM, the job's
    newest photo of the finished lights, and the house's notes and address, fill in until you
    type your own.
* **Installer photo guide**. Turn on colors in **Labels and zip ties**, then choose **Photo →
  Zip ties** or **Photo options → Show zip-tie colors**. Strands follow their assigned colors.
  The dots give the tie count. Night mode always shows the actual bulbs. To export the marked
  daytime photo, choose **Save picture → Installer zip-tie guide**. Regular exports stay clean.
* **Labels and zip ties**: from the Install tab (🏷 Labels), the ⋯ menu, a photo's ⋯ (that
  photo's items) or an item's details (🏷 Print a label for C05). Small labels, names first:
  the big line is what you need in your hand, a cord's length on both ends (`25 ft`), where
  lights and props go (`Garage peak`), or the gear's name; under it, small, the name and the
  code (`C9 garage run · L02`), which stays the same year to year. Switch either to the name,
  or give any item its own label text. Optionally the install sheet's step number (reprint
  when the plan changes), where it plugs in, the storage spot, and which outlet powers it
  (`Garage peak · L02 · on O03`, for two outlets sharing a tie colour).
  * **Which:** everything, one outlet or one photo; all, new this year, or not printed yet
    (**✓ Mark these as printed** after printing); untick any item to leave it out.
  * **Paper:** plain paper (a flag that folds around a cord, small, large), **Avery 5160/8160**
    (30 per sheet) or **5167/8167** (80 small labels) with **Start at label #** for a partly
    used sheet, any custom size, or a label maker (copy, or CSV for P-touch / Dymo). Wide
    labels can be flags too. Bigger text if you like. Print sheets at 100% (actual size).
  * **Labels that stay on all season:** a label maker with laminated tape survives outdoors.
    **Label maker: wrap around the cord** repeats each label three times, so it reads from
    any side once wrapped round the cord just behind the male plug (flexible tape such as
    Brother TZe-FX or Dymo Rhino nylon; clear tape hides best). At the plug it sits at the
    outlet or connection, out of sight, so it never needs to come off.
  * **Zip ties, both optional:** a colour for each outlet (everything it powers gets that
    colour; pick black, white or green to blend in), and one tie per story (1 = first floor,
    2 = second story). Ground stakes (stake lights, yard stakes) get **brown** and trees and
    bushes **green**, to blend in; change either, or set it to "Their outlet's colour". Any
    item can have its own colour (Set up, next to its story). Outlets skip the colours kept for
    stakes and trees; a big house with more outlets than colours gets them round again (the
    outlet's row says "also O07"). The sheet counts the labels and ties to get ready. The Install tab
    and install sheet show the same dots, and steps say "2nd story". Take-down steps say which
    ties to put on as each thing comes down: "Unplug C9 upper peak (L02, 2nd story) from the
    end of C9 lower eave (L01). Add 2 red ties at the plug. Store in T-001." (cords: "at each end").
  * **On the plan and the photo:** with marks on, each card in the plan (on screen, printed and
    in the SVG) ends with its ties ("●● 2 red ties"; an outlet says "Red ties"), and a key says
    "Colour = outlet (brown = stakes, green = trees) · dots = story". On the photo only the
    selected item shows its ties, by its plug, and the take-down install sheet's photo shows
    each item's under its number. Night, 📸 Save picture and pictures for mockups never show them.
  * IDs are never reused, so a printed label stays right. The letter says what kind of thing it
    is (O outlet, C cord, S splitter, K smart plug, P controller, T enclosure, L lights and
    props) and the number the order it was added in; cords and gear share their numbers across
    your plans, so one cord keeps one label. Type your own ID in the outline to choose one.
* **Print the plan diagram** (⋯ menu or the Install tab): one outlet per page, wide or tall,
  sideways or upright.
* **Cords that no longer reach**: once a photo is measured, an extension cord too short for
  the gap it spans is drawn red and dashed with "needs ~42 ft", and one tap swaps in a long
  enough one. The shopping list starts with these.
* **Shopping list** (⋯ menu, or the photo's ⋯): feet of lights by type, colour and spacing
  (bulb counts for C9s and stakes, plus 10% for corners), bushes with net counts, zip cord
  and its females, extension cords by length, gear and props. Lengths come from each item,
  or from the measured photo (~). "Only items marked New this year" lists what to buy.
  Copy as text or download a CSV; tap an ID to jump to that item.
  * **Strands and wire**: a lights item's details take **Strands** (how many strands it uses,
    counted or planned) and, under **Lights**, its **Wire** colour (green, white, black or
    brown). Each light line names its wire, so green-wire and white-wire minis are bought
    apart, and runs, bushes and mega trees with strands counted are bought by the strand.
  * **Prices and budget**: type a price per string, foot, cord or each; the list shows each
    line's cost and **Total · bought · left to buy**. Tick what you have bought. Prices carry
    into next year; the ticks start fresh. The CSV includes the quantities to buy, prices
    and costs.
* **Gear numbers across plans**: extension cords (C), splitters (S), smart plugs and timers
  (K), controllers (P) and totes (T) are numbered across all your plans, so C05 is one
  physical cord with one label even when the front and the back are separate plans. "+ Add"
  keeps **Your gear from other plans** folded at the bottom (most plans are other houses):
  open it to reuse a cord you already own under its number.
  ⋯ → **Your gear across plans** lists every piece and where it is used, and flags a number
  used for two different things (fix with **Give it a new number** or **Same as**). Example
  plans are left out.
* **Naming plans**: **New** (on a phone, **＋ New plan…** at the bottom of the plan list) asks for a name ("Front yard 2026"; **Later** keeps "New display
  2026"), and ⋯ → **Rename this plan…** renames any plan. The name is the plan's first line
  in Edit as text, so either way works.
* **⋯ menu**: Rename this plan, Edit as text, Copy for next year, Shopping list, Your gear
  across plans and Sync with other devices up top (on a phone, the light/dark switch too); the rest folds into three groups (tap one to open it):
  **🖨 Print and labels** (Install sheet, Labels and zip ties, Print the plan diagram),
  **🕘 History** (Restore points, Changes since last year) and **📁 Backup and files** (Copy plan
  to paste elsewhere, Paste a copied plan, Back up all plans, Import a backup, Excel download
  and import, Items as CSV, Device list for other apps). Delete this plan is last.
* **Move one plan to another phone or app**: ⋯ → 📁 Backup and files → **Copy plan to paste
  elsewhere** puts the plan and its photos on the clipboard; in the other copy of the app (or a
  business app built on this editor), ⋯ → **Paste a copied plan** adds it as a new display. No
  file to save or find, which suits an iPhone; with Apple's Universal Clipboard it also goes from
  an iPhone to a Mac. If the browser won't share the clipboard, a box opens to paste into by
  hand, and a copy the browser refuses downloads as a file instead.
* **My presets**: "Save as preset" on any item; it then shows in the picker.
* **Back up regularly**: one tap on **Back up** (💾 on a phone) in the top bar downloads every
  display as one JSON file; ⋯ → 📁 Backup and files → **Import a backup** restores it. Everything lives in this browser, and
  clearing site data deletes it; after a fair amount of work the app reminds you to back up.
  On iPhone, add it to the Home Screen so Safari keeps your plans (the app shows a one-time
  tip). When a new version is published, a note offers to reload.
* **Sync with other devices** (⋯ menu): turn it on and
  type the code on your other device, or open the sync link there. Plans and photos are
  scrambled (end-to-end encrypted) on your device before they are sent, with the code as the
  key; the server keeps only the scrambled copy and cannot read it. No account, no
  password, so keep the code private. An edit made on both devices at once keeps the other
  version in Restore points. **Nothing leaves your device unless you turn sync on** (or use
  Measure from above, which loads public aerial photos and, if you type one, looks up the
  address).
* **Plan** on a phone uses the **tall layout**: each item under what it plugs into, one step
  in, so it reads top to bottom without panning sideways. Switch between tall and wide in
  the diagram's ⋯ menu (remembered on this device). Phones open one outlet at a time; tap
  **All outlets** for everything. **Fit** never shrinks text below readable size; pan instead.
  Every card has a round **+** on its edge to plug something into it; a corner key says
  which colour is which (outlets in red, cords and plugs, lights and props, controllers, new
  this year); cards show
  feet, counts and status, not watts. A selected item drawn on a photo has **📷 On photo**,
  which opens that photo with it selected. Strand cards show their feet measured on the photo
  and their bulbs (~42 ft · 43 bulbs); once the plan has a photo, outlets, lights and props on
  no photo yet say "📷 not on a photo", and a **📷 N not on a photo** chip above the plan
  highlights them.
* After the first visit it works offline, and can be added to the iPhone home screen.

## Excel

* **Download as Excel (.xlsx)**: an *Items* sheet with one row per item (id, kind, type, name,
  plugs_into, socket, watts, amps, length, sockets, location, circuit, storage, tags, notes…)
  in diagram order, and a *Display* sheet with the title, season and year. Text never turns
  into a formula.
* **Import from Excel…** always makes a **new display**; nothing already here changes. Edit
  the downloaded sheet and import it, or type your own: only a `name` column is required.
  Missing IDs and kinds are filled in as if you had typed the line; an unknown `plugs_into`
  or a loop leaves that item not plugged in and the message says which row.
* Excel holds items and wiring only. Photos, drawn runs and light looks are in the JSON backup,
  which stays the complete copy.

## Device file for other tools

**Device list for other apps** (in 📁 Backup and files) downloads `<display>-devices.json`, a flat list your
show-control dashboard (or anything else) can read, so devices are entered only here. It is
an export only; edit devices in this app.

```jsonc
{
  "format": "holiday-devices", "version": 1, "exportedAt": "2026-11-24T…Z",
  "display": { "id": "…", "title": "Christmas 2026", "season": "christmas", "year": 2026 },
  "devices": [
    { "id": "C02", "name": "black cord", "kind": "cord", "type": null,
      "outlet": "O01",          // wall outlet at the top of its power chain (null if unplugged)
      "plugsInto": "K01", "socket": "left", "link": "power",
      "zone": "Front porch",    // its Location, else the nearest one above it
      "location": null, "circuit": "Garage 15A", "watts": null, "amps": null, "qty": 1,
      "status": "planned", "retired": false, "storage": "Tote 3", "tags": [], "notes": null }
  ],
  "signals": [ { "from": "K03", "to": "L40", "type": "hdmi" } ]
}
```

`kind` is one of outlet, smartplug, cord, splitter, controller, enclosure, load; `type` is the
load category (c9, projector, inflatable…) or power subtype (spt, timer…). Watts and amps are
as entered (the total for that line). New fields may be added in version 1; anything that
changes meaning gets a new version number.

## Edit as text (⋯ menu)

For pasting a list or bulk edits, the plan can also be edited as an indented outline:

```
# Christmas 2026
O01 Front porch outlet @15A GFCI
  K01 Kasa 2-port smart plug
    left: C02 black cord 10ft
      S02 4-way splitter
        Roofline C9 warm white  x2  300W
        3: Unused socket
    right: Porch spotlight 15W
      ~HDMI Epson 880 (signal)
```

* Two spaces of indentation = "plugged into the line above". Tabs count as two spaces.
* `left:` `right:` `1:` `tap1:` `end:` name the socket. Without one, children are numbered in
  order (on runs: tap 1, tap 2… then end).
* `@15A`, `GFCI`, `10ft`, `~5ft` (approx), `x2`, `300W`, `2.5A` anywhere on a line.
  Watts and amps are the **total for the line**.
* `[cord]`, `[load]`, `[tote]` force the kind; `[installed]`, `[verified]`, `[new]`,
  `[retired]`; any other `[word]` is a tag.
* `~HDMI` / `~BLE` / `~WiFi` / `~AUX` at the start, or `(signal)` at the end, is a signal link.
  If it names exactly one existing item (or gives its ID), it links to that item.
* `Unused socket` records an empty socket. `#` lines are comments; a top-level `#` is a heading.
* IDs (`O01` outlet, `K01` smart plug, `C01` cord, `S01` splitter, `T01` tote, `P01`
  controller, `L01` load) are assigned automatically and never renumbered when you insert lines.

## Develop

```
npm install
npm run dev      # local preview
npm test         # Vitest: parser, builder, serializer, ID stability, layout, export
npm run build    # type-check + static build in dist/
npm run test:e2e # Playwright smoke tests (desktop + phone) against the built app
```

The editor is shared with the Goodnight Glow CRM, which uses this repository's `src/` as it is
at a pinned commit (PLAN.md, "One editor, two apps"). Storage goes through `src/store/backend.ts`;
features the CRM does its own way are switches (`features` in the backend).

Pushing to `main` runs tests, builds, and deploys to GitHub Pages (enable Pages with
**Source: GitHub Actions** first). The build uses a relative base path, so it works under any
repository name.

## Layout

```
fixtures/halloween-2026.outline.txt   acceptance fixture (real Halloween 2026 wiring)
fixtures/christmas-2026.outline.txt   example Christmas plan (not as-built)
src/model/types.ts                    data model
src/model/graph.ts                    socket numbering, unused sockets, stats
src/outline/parse.ts                  text → lines (total, never throws)
src/outline/build.ts                  lines → model, stable IDs, signal references
src/outline/serialize.ts              model → text (untouched lines kept verbatim)
src/outline/lineMatch.ts              line diff used to carry IDs across edits
src/diagram/layout.ts                 tree layout per outlet (pure, shared with export)
src/diagram/svg.ts                    standalone SVG export
src/diagram/Diagram.tsx               React Flow view, readable fit
src/ui/OutlineEditor.tsx, TextSheet.tsx  "Edit as text": textarea with line gutter and error markers
src/ui/SelectionBar.tsx               one-tap actions for the selected item
src/ui/FindBox.tsx, HelpSheet.tsx     find; shortcuts and colour legend
src/model/navigate.ts                 arrow-key navigation, find
src/presets/suggest.ts                picker suggestions by context
src/ui/PresetPicker.tsx               icon picker (Recent, Favorites, search)
src/ui/NodePanel.tsx                  item details panel
src/model/actions.ts                  add / re-plug / unplug / delete / edit (pure, tested)
src/model/history.ts                  undo/redo shared by both editors
src/outline/sync.ts                   model → outline after diagram edits
src/presets/presets.ts                preset library
src/model/season.ts                   copy for next year, compare, restore-point retention
src/ui/InstallTab.tsx, Dialogs.tsx    install/take-down steps, restore/copy/changes dialogs
src/export/installSteps.ts            plug-in order and take-down order in words
src/ui/PlanDiagrams.tsx               printing the plan diagram
src/export/labels.ts, LabelSheet.tsx  labels and zip-tie marks (paper, flags, label maker)
src/export/csv.ts, backup.ts          CSV export, JSON backup and safe import
src/export/xlsx.ts, workbook.ts       Excel: small .xlsx reader/writer, items sheet export/import
src/export/devices.ts                 device list JSON for other tools (dashboard)
src/presets/custom.ts                 save as preset, outline autocomplete
src/photo/                            photo overlay: geometry, actions, editor, pane
src/store/db.ts                       IndexedDB (Dexie), serialized writes
public/sw.js                          offline app shell
tests/*.spec.ts                       Playwright: smoke, tap editing, O02 acceptance, plan keyboard/find/fold, field mode, library/labels/backup, photo
```

/** Photo view actions (pure). Placing items never changes their wiring. */
import { type ActionResult, ActionError, type NewItem, type Target, addNode, replug, subtreeIds } from '../model/actions';
import { inlineFemales, isRun, powerChildren, powerParent, socketLabels, spliceable, takesInlineFemales } from '../model/graph';
import type { Display, DisplayNode, Measure, Placement, PhotoView, YardScale } from '../model/types';
import {
  type Pt,
  cordFor,
  drawnAsRun,
  feetPerPxFrom,
  gapFt,
  hasScale,
  nearestOnPolyline,
  partTaps,
  plugPoint,
  runParts,
  runSocketSpots,
  shapePx,
  tapPositions,
  toPx,
} from './geometry';

const clone = (d: Display): Display => structuredClone(d);

/** A photo is no longer one of a run's parts (taken off it, or the photo removed). */
function dropPart(n: DisplayNode, viewId: string) {
  if (!n.parts?.includes(viewId)) return;
  n.parts = n.parts.filter((v) => v !== viewId);
  if (n.parts.length < 2) delete n.parts;
}

export function addView(display: Display, view: PhotoView): ActionResult {
  const d = clone(display);
  d.views = [...(d.views ?? []), view];
  return { display: d };
}

/** Remove a photo view and every placement on it (the items themselves stay). */
export function removeView(display: Display, viewId: string): ActionResult {
  const d = clone(display);
  d.views = (d.views ?? []).filter((v) => v.id !== viewId);
  if (!d.views.length) delete d.views;
  for (const n of Object.values(d.nodes)) {
    if (n.placements?.[viewId]) {
      delete n.placements[viewId];
      if (!Object.keys(n.placements).length) delete n.placements;
    }
    dropPart(n, viewId);
  }
  return { display: d };
}

export function updateView(display: Display, viewId: string, patch: Partial<Pick<PhotoView, 'name' | 'feetPerPx'>>): ActionResult {
  const d = clone(display);
  const v = d.views?.find((x) => x.id === viewId);
  if (!v) throw new ActionError('That photo is no longer here');
  Object.assign(v, patch);
  if (v.feetPerPx === undefined) delete v.feetPerPx;
  return { display: d };
}

function valid(p: Placement): boolean {
  const ok = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (p.kind === 'point') return ok(p.x) && ok(p.y);
  if (p.kind === 'path' && p.taps && !p.taps.every(ok)) return false;
  return p.points.length >= (p.kind === 'area' ? 3 : 2) && p.points.every(([x, y]) => ok(x) && ok(y));
}

/** Put an item on a photo (or take it off with null). */
export function setPlacement(display: Display, nodeId: string, viewId: string, placement: Placement | null): ActionResult {
  if (!display.nodes[nodeId]) throw new ActionError(`No item ${nodeId}`);
  if (!display.views?.some((v) => v.id === viewId)) throw new ActionError('That photo is no longer here');
  if (placement && !valid(placement))
    throw new ActionError(placement.kind === 'area' ? 'Outline the bush with at least three points' : 'A light run needs at least two points on the photo');
  const d = clone(display);
  const n = d.nodes[nodeId];
  if (placement) n.placements = { ...(n.placements ?? {}), [viewId]: placement };
  else if (n.placements) {
    delete n.placements[viewId];
    if (!Object.keys(n.placements).length) delete n.placements;
  }
  if (!placement || placement.kind !== 'path') dropPart(n, viewId);
  return { display: d, nodeId };
}

/**
 * One strand drawn in parts on several photos (D89), in order from the plug end, or `null` to
 * make each photo show the same lights again. The run's inline females stay where they are:
 * joining keeps them on the first part (later parts start with none); splitting leaves each
 * photo with all of them, spread as before.
 */
export function setRunParts(display: Display, runId: string, parts: string[] | null): ActionResult {
  const node = display.nodes[runId];
  if (!node) throw new ActionError(`No item ${runId}`);
  const d = clone(display);
  const n = d.nodes[runId];
  if (!parts) {
    const split = partTaps(node, inlineFemales(node));
    delete n.parts;
    // Each photo gets every female again; the first part keeps its spots.
    if (split) for (const [v, p] of split) if (n.placements?.[v]?.kind === 'path') (n.placements[v] as { taps?: number[] }).taps = p.offset === 0 ? p.positions : undefined;
    for (const pl of Object.values(n.placements ?? {})) if (pl.kind === 'path' && !pl.taps) delete pl.taps;
    return { display: d, nodeId: runId };
  }
  const list = parts.filter((v, i) => parts.indexOf(v) === i);
  if (list.length < 2) throw new ActionError(`Draw ${runId} on two photos first`);
  for (const v of list) {
    if (!d.views?.some((x) => x.id === v)) throw new ActionError('That photo is no longer here');
    if (n.placements?.[v]?.kind !== 'path') throw new ActionError(`Draw ${runId} as a run on each photo first`);
  }
  const before = partTaps(node, inlineFemales(node));
  const count = inlineFemales(node);
  n.parts = list;
  // Females already placed keep their spots: on their own part when it was split before,
  // otherwise all on the first part.
  list.forEach((v, i) => {
    const pl = n.placements![v] as Extract<Placement, { kind: 'path' }>;
    const kept = before?.get(v)?.positions;
    pl.taps = kept ?? (i === 0 ? tapPositions(pl, count) : []);
  });
  return { display: d, nodeId: runId };
}

/**
 * Add a new item straight onto the photo. It starts "not plugged in yet" (wiring is never
 * guessed) unless a target is given ("+ Plug in" on the photo).
 */
export function addPlacedNode(display: Display, item: NewItem, viewId: string, placement: Placement, target: Target = { parent: null }): ActionResult {
  const added = addNode(display, item, target);
  const placed = setPlacement(added.display, added.nodeId!, viewId, placement);
  return { ...placed, warning: added.warning };
}

// ---- Inline females on a run (SPT-1 vampire plugs, C9 stringer taps)

/**
 * Put a run's inline females at new positions along it. `entries` lists every female after
 * the change, in any order: its position and its current name (null for a new one). They are
 * renumbered tap1, tap2… from the plug end, and whatever is plugged in moves with its female.
 */
function arrangeTaps(display: Display, runId: string, viewId: string, entries: { along: number; old: string | null }[]): { display: Display; names: (string | null)[] } {
  const node = display.nodes[runId];
  const before = inlineFemales(node);
  // A run drawn in parts: this photo's females in its part's place, the other parts' as they are (D89).
  const split = partTaps(node, before);
  const groups = split
    ? runParts(node)!.map((v) => ({
        v,
        entries: v === viewId ? [...entries].sort((a, b) => a.along - b.along) : split.get(v)!.positions.map((p, i) => ({ along: p, old: `tap${split.get(v)!.offset + i + 1}` as string | null })),
      }))
    : [{ v: viewId, entries: [...entries].sort((a, b) => a.along - b.along) }];
  const sorted = groups.flatMap((g) => g.entries);
  const rename = new Map<string, string>();
  sorted.forEach((e, i) => e.old && rename.set(e.old, `tap${i + 1}`));
  const shift = sorted.length - before;
  const labels = socketLabels(display, runId);
  const d = structuredClone(display);
  for (const link of powerChildren(d, runId)) {
    const lab = labels.get(link.id);
    if (!lab || !/^(tap\d+|end)$/.test(lab)) continue;
    const n = Number(lab.slice(3));
    // Names stay with their female; ones past the known taps (overflow) shift along.
    link.port = lab === 'end' ? 'end' : (rename.get(lab) ?? (n > before ? `tap${n + shift}` : lab));
  }
  const run = d.nodes[runId];
  run.outputs = sorted.length + (run.endFemale !== false ? 1 : 0);
  const order = sorted.map((e) => e.old);
  const reordered = order.some((o, i) => o !== null && o !== `tap${i + 1}`) || sorted.length !== before;
  for (const [vid, pl] of Object.entries(run.placements ?? {})) {
    if (pl.kind !== 'path') continue;
    const group = split && groups.find((g) => g.v === vid);
    if (group) pl.taps = group.entries.map((e) => Math.min(1, Math.max(0, e.along)));
    else if (vid === viewId) pl.taps = sorted.map((e) => Math.min(1, Math.max(0, e.along)));
    else if (reordered) delete pl.taps; // other photos fall back to even spacing
  }
  return { display: d, names: order };
}

function runOnPhoto(display: Display, runId: string, viewId: string) {
  const node = display.nodes[runId];
  if (!node) throw new ActionError(`No item ${runId}`);
  if (!isRun(node)) throw new ActionError(`${runId} is not a zip cord or light string, so it has no inline females`);
  const placement = node.placements?.[viewId];
  if (!placement || placement.kind !== 'path') throw new ActionError(`Draw ${runId} on this photo first`);
  const n = node.outputs === undefined ? 0 : inlineFemales(node);
  const parts = runParts(node);
  if (parts && !parts.includes(viewId)) throw new ActionError(`${runId} is one strand drawn in parts on other photos: add its females there`);
  const part = partTaps(node, n)?.get(viewId);
  const positions = part ? part.positions : tapPositions(placement, n);
  // Their names: numbered on from the parts before, on a run drawn in parts.
  const names = positions.map((_, i) => `tap${(part?.offset ?? 0) + i + 1}`);
  return { node, placement, positions, names };
}

/** Splice an inline female into a run at a spot along it (0..1). Returns its socket name. */
export function spliceFemale(display: Display, runId: string, viewId: string, along: number): ActionResult & { port: string } {
  if (display.nodes[runId] && !takesInlineFemales(display.nodes[runId]))
    throw new ActionError(`${runId} has one female, at the end. Only zip cord, C9 rooflines and stake lights take inline females.`);
  const { positions, names } = runOnPhoto(display, runId, viewId);
  const entries = [...positions.map((p, i) => ({ along: p, old: names[i] as string | null })), { along: Math.min(0.995, Math.max(0.005, along)), old: null }];
  const r = arrangeTaps(display, runId, viewId, entries);
  return { display: r.display, nodeId: runId, port: `tap${r.names.indexOf(null) + 1}` };
}

/** Slide an inline female (0-based index) to another spot along its run. */
export function moveFemale(display: Display, runId: string, viewId: string, index: number, along: number): ActionResult {
  const { positions, names } = runOnPhoto(display, runId, viewId);
  if (index < 0 || index >= positions.length) throw new ActionError('That female is no longer there');
  const entries = positions.map((p, i) => ({ along: i === index ? Math.min(0.995, Math.max(0.005, along)) : p, old: names[i] as string | null }));
  return { display: arrangeTaps(display, runId, viewId, entries).display, nodeId: runId };
}

/** Take an empty inline female off a run. */
export function removeFemale(display: Display, runId: string, viewId: string, index: number): ActionResult {
  const { positions, names } = runOnPhoto(display, runId, viewId);
  const name = names[index];
  const used = powerChildren(display, runId).find((l) => l.to && socketLabels(display, runId).get(l.id) === name);
  if (used) throw new ActionError(`${used.to} is plugged into ${runId} ${name.replace('tap', 'tap ')}; unplug it first`);
  const entries = positions.flatMap((p, i) => (i === index ? [] : [{ along: p, old: names[i] as string | null }]));
  return { display: arrangeTaps(display, runId, viewId, entries).display, nodeId: runId };
}

// ---- Plugging in on the photo

/** Where a cable leaves `target` on this photo (a female on a run, or the item itself). */
function socketPoint(display: Display, view: PhotoView, target: Target) {
  if (!target.parent) return undefined;
  const parent = display.nodes[target.parent];
  const placement = parent?.placements?.[view.id];
  if (!placement) return undefined;
  const spots = runSocketSpots(display, target.parent, view);
  const spot = spots?.find((s) => s.port === target.port) ?? spots?.find((s) => !s.childId);
  return spot ? { at: spot.at, onRun: true } : { at: plugPoint(placement, view), onRun: false };
}

/**
 * Plug an item in on the photo. When a light string (or a female on a run) is involved and
 * the two ends do not meet, an extension cord goes in between, sized from the photo's scale
 * to the next common length. `autoCord: false` plugs straight in.
 */
export function plugOnPhoto(
  display: Display,
  view: PhotoView,
  childId: string,
  target: Target,
  opts: { autoCord?: boolean; isNew?: boolean; reachFt?: number } = {},
): ActionResult & { cordId?: string; cordFt?: number } {
  const child = display.nodes[childId];
  if (!child) throw new ActionError(`No item ${childId}`);
  if (target.parent && subtreeIds(display, childId).has(target.parent)) {
    throw new ActionError(target.parent === childId ? 'An item cannot plug into itself' : `${target.parent} is plugged into ${childId}; that would make a loop`);
  }
  const from = socketPoint(display, view, target);
  const mine = child.placements?.[view.id];
  if (opts.autoCord !== false && from && mine && (from.onRun || drawnAsRun(child))) {
    const gap = gapFt(from.at, plugPoint(mine, view), view);
    if (gap > (opts.reachFt ?? 1.5)) {
      const cordFt = hasScale(view) ? cordFor(gap) : undefined;
      const cord: NewItem = { kind: 'cord', label: 'Green extension cord', color: 'green', outputs: 1, lengthFt: cordFt, isNew: opts.isNew };
      const added = addNode(display, cord, target);
      const moved = replug(added.display, childId, { parent: added.nodeId! });
      return { display: moved.display, nodeId: childId, cordId: added.nodeId, cordFt, warning: added.warning ?? moved.warning };
    }
  }
  return replug(display, childId, target);
}

/** How far an item's own lead reaches to a female on a zip cord, before it needs an extension cord. */
export const CORD_REACH_FT = 4;
/** An open female this close to the best spot is used instead of splicing another. */
const REUSE_FT = 2;

/**
 * Plug an item into a zip cord (or C9 stringer) on the photo where it is nearest: an open
 * female close to that spot is used, otherwise a vampire female is spliced in there. So
 * females go where things plug in, and nothing needs placing beforehand. Falls back to a
 * plain plug-in when either is not on this photo.
 */
export function plugIntoCord(
  display: Display,
  view: PhotoView,
  childId: string,
  runId: string,
  opts: { autoCord?: boolean; isNew?: boolean } = {},
): ActionResult & { cordId?: string; cordFt?: number; port?: string; spliced?: boolean } {
  const run = display.nodes[runId];
  const child = display.nodes[childId];
  const runPl = run?.placements?.[view.id];
  const mine = child?.placements?.[view.id];
  if (!spliceable(run) || runPl?.kind !== 'path' || !mine || run.outputs === undefined) return plugOnPhoto(display, view, childId, { parent: runId }, opts);
  if (subtreeIds(display, childId).has(runId)) {
    throw new ActionError(`${runId} is plugged into ${childId}; that would make a loop`);
  }
  const near = nearestOnPolyline(shapePx(runPl, view, run.smooth)!, plugPoint(mine, view));
  const open = (runSocketSpots(display, runId, view) ?? []).filter((s) => !s.childId || s.childId === childId);
  const reuse = open
    .map((s) => ({ s, d: gapFt(s.at, near.at, view) }))
    .filter((x) => x.d <= REUSE_FT)
    .sort((a, b) => a.d - b.d)[0]?.s;
  let d = display;
  let port = reuse?.port;
  if (!port) {
    const r = spliceFemale(display, runId, view.id, near.along);
    d = r.display;
    port = r.port;
  }
  const res = plugOnPhoto(d, view, childId, { parent: runId, port }, { ...opts, reachFt: CORD_REACH_FT });
  return { ...res, port, spliced: !reuse };
}

/**
 * Items on this photo that are not plugged in yet and sit within `maxFt` of a zip cord, in
 * order along it (from the plug end): what "Plug in nearby" would plug in.
 */
export function nearbyUnplugged(display: Display, view: PhotoView, runId: string, maxFt = 6): string[] {
  const run = display.nodes[runId];
  const runPl = run?.placements?.[view.id];
  if (!spliceable(run) || runPl?.kind !== 'path') return [];
  const shape = shapePx(runPl, view, run.smooth)!;
  const out: { id: string; along: number }[] = [];
  for (const n of Object.values(display.nodes)) {
    const pl = n.placements?.[view.id];
    if (!pl || n.id === runId || n.kind === 'outlet' || powerParent(display, n.id)) continue;
    if (subtreeIds(display, n.id).has(runId)) continue; // the cord is plugged into it
    const near = nearestOnPolyline(shape, plugPoint(pl, view));
    if (gapFt(near.at, plugPoint(pl, view), view) <= maxFt) out.push({ id: n.id, along: near.along });
  }
  return out.sort((a, b) => a.along - b.along).map((x) => x.id);
}

/** Plug every nearby unplugged item into the zip cord, each at its own spot. */
export function plugNearbyIntoCord(display: Display, view: PhotoView, runId: string, opts: { autoCord?: boolean; isNew?: boolean } = {}): ActionResult & { plugged: string[] } {
  const ids = nearbyUnplugged(display, view, runId);
  let d = display;
  for (const id of ids) d = plugIntoCord(d, view, id, runId, opts).display;
  return { display: d, nodeId: runId, plugged: ids };
}

/**
 * Swap a run's ends: the plug (male) end becomes the far end and the end female moves to
 * where the plug was. Inline females keep their spots and renumber from the new plug end.
 */
export function swapEnds(display: Display, runId: string, viewId: string): ActionResult {
  const node = display.nodes[runId];
  const placement = node?.placements?.[viewId];
  if (!placement || placement.kind !== 'path') throw new ActionError(`Draw ${runId} on this photo first`);
  const parts = runParts(node);
  if (parts?.includes(viewId)) return swapParts(display, runId, parts);
  let d = display;
  if (isRun(node) && node.outputs !== undefined && inlineFemales(node) > 0) {
    const positions = tapPositions(placement, inlineFemales(node));
    d = arrangeTaps(display, runId, viewId, positions.map((p, i) => ({ along: 1 - p, old: `tap${i + 1}` }))).display;
  } else d = structuredClone(display);
  const pl = d.nodes[runId].placements![viewId];
  if (pl.kind === 'path') pl.points = [...pl.points].reverse();
  return { display: d, nodeId: runId };
}

/**
 * Swap the ends of a run drawn in parts: the last part's far end becomes the plug, the parts
 * go in the other order, and the inline females renumber from the new plug end (D89).
 */
function swapParts(display: Display, runId: string, parts: string[]): ActionResult {
  const node = display.nodes[runId];
  const n = inlineFemales(node);
  const split = partTaps(node, n)!;
  const labels = socketLabels(display, runId);
  const d = structuredClone(display);
  for (const link of powerChildren(d, runId)) {
    const lab = labels.get(link.id);
    const m = /^tap(\d+)$/.exec(lab ?? '');
    if (lab === 'end') link.port = 'end';
    else if (m && Number(m[1]) <= n) link.port = `tap${n + 1 - Number(m[1])}`;
  }
  const run = d.nodes[runId];
  run.parts = [...parts].reverse();
  for (const v of parts) {
    const pl = run.placements![v];
    if (pl.kind !== 'path') continue;
    pl.points = [...pl.points].reverse();
    pl.taps = split.get(v)!.positions.map((p) => 1 - p).reverse();
  }
  return { display: d, nodeId: runId };
}

// ---- Measuring: several measurements make a steadier scale

/**
 * Feet per pixel on the house from its measurements (not the yard ones): total feet over
 * total pixels (long ones count more).
 */
export function scaleFrom(measures: Measure[], view: Pick<PhotoView, 'width' | 'height'>): number | undefined {
  let ft = 0;
  let px = 0;
  for (const m of measures) {
    if (m.on === 'yard') continue;
    const fpp = feetPerPxFrom(m.a as Pt, m.b as Pt, m.ft, view);
    if (!fpp) continue;
    ft += m.ft;
    px += m.ft / fpp;
  }
  return px > 0 ? ft / px : undefined;
}

/**
 * The yard's scale from measurements of things on the ground. Two or more at different depths
 * give feet per pixel = k / (y − h) (a least-squares line through 1/fpp against the row);
 * otherwise a constant. Undefined without yard measurements.
 */
export function yardScaleFrom(measures: Measure[], view: Pick<PhotoView, 'width' | 'height'>): YardScale | undefined {
  const pts = measures
    .filter((m) => m.on === 'yard')
    .map((m) => {
      const a = toPx(m.a as Pt, view);
      const b = toPx(m.b as Pt, view);
      return { y: (a[1] + b[1]) / 2, top: Math.min(a[1], b[1]), fpp: feetPerPxFrom(m.a as Pt, m.b as Pt, m.ft, view), ft: m.ft };
    })
    .filter((p): p is { y: number; top: number; fpp: number; ft: number } => !!p.fpp);
  if (!pts.length) return undefined;
  // Things count as "in the yard" from a little above the farthest yard measurement.
  const ground = Math.max(0, Math.min(...pts.map((p) => p.top)) - 0.03 * view.height);
  const ys = pts.map((p) => p.y);
  if (pts.length >= 2 && Math.max(...ys) - Math.min(...ys) > 0.04 * view.height) {
    const n = pts.length;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    const mi = pts.reduce((a, p) => a + 1 / p.fpp, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (const p of pts) {
      sxy += (p.y - my) * (1 / p.fpp - mi);
      sxx += (p.y - my) ** 2;
    }
    const slope = sxy / sxx;
    // Nearer (lower in the photo) must look bigger; the horizon must be above every measurement.
    if (slope > 0) {
      const h = my - mi / slope;
      if (h < Math.min(...ys) - 0.02 * view.height) return { ground, k: 1 / slope, h };
    }
  }
  const ft = pts.reduce((a, p) => a + p.ft, 0);
  const px = pts.reduce((a, p) => a + p.ft / p.fpp, 0);
  return { ground, c: ft / px };
}

/** Both scales of a photo from its measurements. */
function applyScales(v: PhotoView) {
  const house = scaleFrom(v.measures ?? [], v);
  const yard = yardScaleFrom(v.measures ?? [], v);
  if (house) v.feetPerPx = house;
  else delete v.feetPerPx;
  if (yard) v.yard = yard;
  else delete v.yard;
}

/** How far apart the house measurements are (0.04 = they agree within 4%), or undefined for one. */
export function measureSpread(measures: Measure[], view: Pick<PhotoView, 'width' | 'height'>): number | undefined {
  const scales = measures
    .filter((m) => m.on !== 'yard')
    .map((m) => feetPerPxFrom(m.a as Pt, m.b as Pt, m.ft, view))
    .filter((x): x is number => !!x);
  if (scales.length < 2) return undefined;
  const mean = scales.reduce((a, b) => a + b, 0) / scales.length;
  return (Math.max(...scales) - Math.min(...scales)) / mean;
}

/** Add a measurement; the photo's scale becomes the combination of all of them. */
export function addMeasure(display: Display, viewId: string, m: Measure): ActionResult {
  const d = clone(display);
  const v = d.views?.find((x) => x.id === viewId);
  if (!v) throw new ActionError('That photo is no longer here');
  if (!feetPerPxFrom(m.a as Pt, m.b as Pt, m.ft, v)) throw new ActionError('Tap two different spots and give a length in feet');
  v.measures = [...(v.measures ?? []), m];
  applyScales(v);
  return { display: d };
}

/** Take a measurement back out (the last one gone clears the scale). */
export function removeMeasure(display: Display, viewId: string, index: number): ActionResult {
  const d = clone(display);
  const v = d.views?.find((x) => x.id === viewId);
  if (!v?.measures?.[index]) throw new ActionError('That measurement is no longer here');
  v.measures = v.measures.filter((_, i) => i !== index);
  if (!v.measures.length) delete v.measures;
  applyScales(v);
  return { display: d };
}

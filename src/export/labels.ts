/**
 * Labels for the things you put up: small, so they read at a glance. Names first (D91): the
 * big line is what you need in your hand, a cord's length ("25 ft"), where lights go ("Garage
 * peak"), or the gear's name; under it the name and the code, small ("C9 garage run · L02"),
 * which ties it to the photo, the plan and the install sheet and stays the same year to year.
 * Optionally the install step number, where it plugs in, and the storage spot.
 *
 * Zip-tie marks (optional, per display) are in ./ties: the colour (outlet, or its place), and
 * as many ties as the story the item goes on.
 */
import { clusterMembers } from '../diagram/layout';
import { homeLink } from '../model/actions';
import { powerChildren, socketLabels } from '../model/graph';
import type { Display, DisplayNode, Marks } from '../model/types';
import { installSteps } from './installSteps';
import { TIE_COLORS, TIE_PLACES, type Ties, outletOf, placeColor, tiesFor } from './ties';

// The zip-tie helpers used to live here.
export { TIE_COLORS, TIE_PLACES, type Ties, autoTieColor, outletOf, placeOf, storyName, tieHex, tieName, tiesFor, tiesText } from './ties';

export interface LabelOptions {
  /** Also label lights and props, not just cords and gear (default true). */
  includeLoads?: boolean;
  /** Cords get a label at each end (default true). */
  bothEnds?: boolean;
  /** Add where it plugs in and what plugs into it. */
  route?: boolean;
  /** Add the storage spot when one is set. */
  storage?: boolean;
  /** Add the outlet it is powered from ("on O03"): settles two outlets sharing a tie colour. */
  outlet?: boolean;
  /** Add its step number on the install sheet (changes when the plan does: reprint then). */
  step?: boolean;
  /** Cords: the length (default) or the name on the second line. */
  cordLine?: 'length' | 'name';
  /** Lights and props: where they go (default) or the name on the second line. */
  lightLine?: 'where' | 'name';
  /** Only items new this year, or only ones whose label has not been printed. */
  only?: 'all' | 'new' | 'unprinted';
  /** Only these items (one outlet, one photo, one item). */
  ids?: ReadonlySet<string>;
}

export interface Label {
  key: string;
  id: string;
  /** Big first line: length, place or name (the same as `sub`). */
  heading: string;
  /** Length, place or name. */
  sub: string;
  /** Small line under it: the name when the big line is not it, and the code ("C9 garage run · L02"). */
  detail: string;
  /** Item name. */
  name: string;
  /** Its step on the install sheet (when asked for). */
  step?: number;
  /** Which end of a cord this label goes on (both-end labels). */
  end?: 'plug' | 'far';
  /** "Kasa smart plug left → 3-way splitter" (when asked for). */
  route?: string;
  storage?: string;
  /** "on O03" (when asked for). */
  outlet?: string;
  ties?: Ties;
  /** One-line text for label makers: "25 ft · C02". */
  text: string;
}

/**
 * Colours for outlets that do not have one yet, in outline order: the ones no outlet uses
 * first, then (a big house has more outlets than colours) round again, so far-apart outlets
 * share. Colours kept for ground stakes or trees and bushes are left for them.
 */
export function assignTieColors(display: Display): Record<string, string> {
  const outlets = clusterMembers(display)
    .map((g) => display.nodes[g.root])
    .filter((n) => n?.kind === 'outlet');
  const kept = new Set(TIE_PLACES.map((p) => placeColor(display.marks, p.id)).filter(Boolean));
  const palette = TIE_COLORS.map((c) => c.id).filter((c) => !kept.has(c));
  const used = new Set(outlets.map((o) => o.tieColor).filter(Boolean));
  let free = palette.filter((c) => !used.has(c));
  const out: Record<string, string> = {};
  for (const o of outlets) {
    if (o.tieColor) continue;
    if (!free.length) free = [...palette];
    out[o.id] = free.shift()!;
  }
  return out;
}

/**
 * New zip-tie settings for a display. The first time colours are turned on, ground stakes get
 * brown and trees and bushes green (each can be changed or turned off), and each outlet without
 * a colour gets one.
 */
export function setMarks(display: Display, marks: Marks): Display {
  const m: Marks = { ...marks };
  if (m.colors && !display.marks?.colors) for (const p of TIE_PLACES) if (m[p.id] === undefined) m[p.id] = p.color;
  let out: Display = { ...display, marks: m };
  if (m.colors) for (const [id, c] of Object.entries(assignTieColors(out))) out = { ...out, nodes: { ...out.nodes, [id]: { ...out.nodes[id], tieColor: c } } };
  return out;
}

/** An item by name, for the route line ("C9 roofline run"); its code when it has no name. */
const nameOf = (display: Display, id: string) => display.nodes[id]?.label.trim() || id;

function where(display: Display, id: string): string | undefined {
  const home = homeLink(display, id);
  if (!home) return undefined;
  if (home.kind === 'signal') return `${home.signalType?.toUpperCase() ?? 'signal'} from ${nameOf(display, home.from)}`;
  const port = socketLabels(display, home.from).get(home.id);
  return port ? `${nameOf(display, home.from)} ${port.replace(/^tap(\d+)$/, 'tap $1')}` : nameOf(display, home.from);
}

function feeds(display: Display, id: string): string | undefined {
  const kids = powerChildren(display, id)
    .map((l) => l.to)
    .filter((x): x is string => !!x)
    .map((x) => nameOf(display, x));
  if (!kids.length) return undefined;
  return kids.length <= 3 ? kids.join(', ') : `${kids.slice(0, 3).join(', ')} +${kids.length - 3}`;
}

/**
 * The second line: your own label text, else a cord's length, where lights or a prop go,
 * or the gear's name (each can be switched to the name).
 */
export function labelSub(n: DisplayNode, opts: Pick<LabelOptions, 'cordLine' | 'lightLine'> = {}): string {
  if (n.labelText) return n.labelText;
  const len = n.lengthFt !== undefined ? `${n.lengthApprox ? '~' : ''}${Math.round(n.lengthFt)} ft` : '';
  if (n.kind === 'cord') return opts.cordLine === 'name' ? n.label : len || n.label;
  if (n.kind === 'load') return opts.lightLine === 'name' ? n.label : n.location || n.label;
  return n.location ? `${n.label} · ${n.location}` : n.label;
}

/**
 * Items that can get a label (outlets never do), in outline order, outlet by outlet: the
 * candidates for the list you tick, before "leave it out" (labelSkip) is applied.
 */
export function labelCandidates(display: Display, opts: Pick<LabelOptions, 'includeLoads' | 'only' | 'ids'> = {}): string[] {
  const out: string[] = [];
  for (const g of clusterMembers(display)) {
    for (const id of g.members) {
      const n = display.nodes[id];
      if (!n || n.kind === 'outlet' || n.retired) continue;
      if (n.kind === 'load' && opts.includeLoads === false) continue;
      if (opts.ids && !opts.ids.has(id)) continue;
      if (opts.only === 'new' && !n.isNew) continue;
      if (opts.only === 'unprinted' && n.labelPrinted) continue;
      out.push(id);
    }
  }
  return out;
}

/** Items that get a label: the candidates you have not left out. */
export function labelledIds(display: Display, opts: Pick<LabelOptions, 'includeLoads' | 'only' | 'ids'> = {}): string[] {
  return labelCandidates(display, opts).filter((id) => !display.nodes[id].labelSkip);
}

export function labelsFor(display: Display, opts: LabelOptions = {}): Label[] {
  const out: Label[] = [];
  const steps = opts.step ? new Map(installSteps(display).map((s) => [s.id, s.n])) : undefined;
  for (const id of labelledIds(display, opts)) {
    const n = display.nodes[id];
    const sub = labelSub(n, opts);
    const storage = opts.storage && n.storage ? n.storage : undefined;
    const ties = tiesFor(display, id);
    const powered = opts.outlet ? outletOf(display, id)?.id : undefined;
    const outlet = powered ? `on ${powered}` : undefined;
    const step = steps?.get(id);
    const name = n.label.trim();
    const detail = name && name !== sub.trim() ? `${name} · ${id}` : id;
    const from = where(display, id);
    const to = feeds(display, id);
    const make = (key: string, route: string | undefined, end?: Label['end']): Label => {
      const text = [step ? `${step}.` : '', `${sub} · ${id}`, outlet, route, storage].filter(Boolean).join(' · ').replace(/^(\d+\.) · /, '$1 ');
      return { key, id, heading: sub, sub, detail, name: n.label, step, end, route, storage, outlet, ties, text };
    };
    if (n.kind === 'cord' && opts.bothEnds !== false) {
      // The same label on both ends, so the two ends of one cord are easy to pair up.
      out.push(make(`${id}:plug`, opts.route ? `into ${from ?? 'nothing yet'}` : undefined, 'plug'));
      out.push(make(`${id}:far`, opts.route ? (to ? `feeds ${to}` : 'feeds nothing yet') : undefined, 'far'));
      continue;
    }
    const route = !opts.route ? undefined : from && to ? `${from} → ${to}` : from ? `into ${from}` : to ? `feeds ${to}` : 'not plugged in';
    out.push(make(id, route));
  }
  return out;
}

/**
 * A label maker's text for a wrap-around label (Brother TZe-FX "Flexible ID", Dymo Rhino nylon):
 * the text three times with a gap, so it reads from any side once wrapped around the cord.
 */
export const wrapText = (text: string, times = 3) => Array.from({ length: times }, () => text).join('   ');

/** What to get ready: labels, and zip ties by colour ('' = no colour). */
export function labelPrep(labels: Label[]): { labels: number; ties: { color: string; count: number }[] } {
  const by = new Map<string, number>();
  for (const l of labels) if (l.ties) by.set(l.ties.color ?? '', (by.get(l.ties.color ?? '') ?? 0) + l.ties.count);
  const order = (c: string) => (c ? TIE_COLORS.findIndex((t) => t.id === c) : 99);
  return { labels: labels.length, ties: [...by].map(([color, count]) => ({ color, count })).sort((a, b) => order(a.color) - order(b.color)) };
}

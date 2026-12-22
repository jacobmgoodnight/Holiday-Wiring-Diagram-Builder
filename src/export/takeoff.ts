/**
 * Shopping list (pure): feet of lights by type and colour, bulbs, zip cord and its females,
 * extension cords by length, gear and props, from the plan and what is drawn on photos.
 * Lengths come from the item (its "ft") or, failing that, from a measured photo.
 */
import { clusterMembers } from '../diagram/layout';
import { homeLink } from '../model/actions';
import { MEGA_TREE_STRANDS } from '../photo/shapes';
import { lightOptsOf } from '../photo/lightOpts';
import { inlineFemales, isRun, isStringer } from '../model/graph';
import type { Display, DisplayNode } from '../model/types';
import { PALETTES, type Pt, areaSizeFt, areaStyle, bulbColors, bulbCount, drawnAsLights, hasScale, lengthFtAlong, paletteOf, partsLengthFt, runLengthFt, runStyle, scaleOnFor, spacingInOf, wiringLines } from '../photo/geometry';

export interface TakeoffLine {
  /** What to buy, e.g. "C9 bulbs · Warm white · 12″ apart". */
  item: string;
  /** How much, e.g. "~132 ft" or "× 2". */
  qty: string;
  /** Extra detail, e.g. "≈ 136 bulbs · buy ~145 ft with 10% for corners". */
  detail?: string;
  ids: string[];
  /** What you buy, for pricing: how many of what ("12 strings", "88 ft"). */
  buy?: { n: number; unit: string };
  /** Stable key for its price and "bought" tick: section and item. */
  key?: string;
}

export interface TakeoffSection {
  title: string;
  lines: TakeoffLine[];
}

export interface TakeoffOptions {
  /** Only items marked "New this year" (what you still have to buy). */
  onlyNew?: boolean;
  /**
   * Only what one photo needs: the items on it, and the cords and gear feeding them. Lengths
   * come from that photo first.
   */
  viewId?: string;
}

/** Items on a photo plus everything upstream of them (cords, splitters, timers). */
export function photoItems(display: Display, viewId: string): Set<string> {
  const out = new Set<string>();
  for (const n of Object.values(display.nodes)) {
    if (!n.placements?.[viewId]) continue;
    for (let id: string | undefined = n.id; id && !out.has(id); ) {
      out.add(id);
      const home = homeLink(display, id);
      id = home?.kind === 'power' ? home.from : undefined;
    }
  }
  return out;
}

const STYLE_NAME = { c9: 'C9/C7 light strings', mini: 'Mini light strings', icicle: 'Icicle lights', pixel: 'Pixels', pathway: 'Ground stake lights', plain: 'Lights' } as const;

/**
 * A C9 stringer is bulk wire with sockets every few inches, cut to length, with bulbs and
 * plugs bought separately; pre-made C9 strings come with bulbs and plugs on both ends.
 */
export { isStringer };

/** Common stringer spool lengths. */
const SPOOLS_FT = [25, 50, 100, 250, 500, 1000];
/** Bulbs per pre-made string: 25 for C9/C7 sets, 100 for mini strings. */
const PER_STRING: Partial<Record<keyof typeof STYLE_NAME, number>> = { c9: 25, mini: 100 };
const EXTRA_NAMES: Record<string, string> = { '#ffd60a': 'Yellow', '#ff6fb5': 'Pink' };

export function colorName(c: string): string {
  const single = PALETTES.find((p) => p.colors.length === 1 && p.colors[0].toLowerCase() === c.toLowerCase());
  return single?.name ?? EXTRA_NAMES[c.toLowerCase()] ?? c;
}

/** "Warm white", "Red & green", or the colours by name. */
export function colorsName(colors: string[]): string {
  const id = paletteOf(colors);
  return id ? PALETTES.find((p) => p.id === id)!.name : colors.map(colorName).join(' & ');
}

/**
 * Length of a run: from the plan, else measured on a photo with a scale. A run drawn in parts
 * across photos adds its parts up, once every part's photo has a scale (D89).
 */
export function lengthOf(display: Display, node: DisplayNode, viewId?: string): { ft: number; approx: boolean } | undefined {
  if (node.lengthFt !== undefined) return { ft: node.lengthFt, approx: !!node.lengthApprox };
  const parts = partsLengthFt(display, node);
  if (parts) return parts.ft === undefined ? undefined : { ft: parts.ft, approx: true };
  const views = [...(display.views ?? [])].sort((a, b) => Number(b.id === viewId) - Number(a.id === viewId));
  for (const view of views) {
    const p = node.placements?.[view.id];
    const ft = p ? runLengthFt(p, view, node.smooth, scaleOnFor(view, node, p)) : undefined;
    if (ft !== undefined) return { ft, approx: true };
  }
  return undefined;
}

/** Light strings come with green, white, black or brown wire: green unless chosen (as drawn). */
export const wireOf = (n: DisplayNode): string => lightOptsOf(n).wireColor;

/** Light lines whose wire isn't green: when they share a key with a green one, they get their own. */
const otherWire = new WeakSet<object>();

/**
 * A light line's name with its wire colour (D86). Its price key stays the name without the
 * wire, as before, so a price typed before still applies; a line by the strand, where it was
 * by the foot or bush, gets a key of its own, so a price per foot is not taken per strand.
 */
function lightItem(plain: string, n: DisplayNode, byStrand = false): { item: string; key: string } {
  const wire = wireOf(n);
  const parts = plain.split(' · ');
  // The wire goes after the colours: "Mini light strings · Warm white · green wire · 4″ apart".
  const at = /″/.test(parts[parts.length - 1]) ? parts.length - 1 : parts.length;
  parts.splice(at, 0, `${wire} wire`);
  const line = { item: parts.join(' · '), key: byStrand ? `${plain} · by the strand` : plain };
  if (wire !== 'green') otherWire.add(line);
  return line;
}

/** `line`, made from `named` (lightItem), keeps its wire mark. */
function keep<T extends object>(named: object, line: T): T {
  if (otherWire.has(named)) otherWire.add(line);
  return line;
}

const fmtFt = (ft: number, approx: boolean) => `${approx ? '~' : ''}${Math.round(ft)} ft`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Bulbs on the light strands (the whole plan, or one photo's), counted like the shopping list:
 * from each strand's length (typed, or measured on a photo) and its spacing. Bushes and mega
 * trees are bought by the net or strand, so they are not in it. `runs` is how many strands
 * there are; `counted` how many had a length.
 */
export function bulbTally(display: Display, viewId?: string): { bulbs: number; runs: number; counted: number; approx: boolean } {
  const only = viewId ? photoItems(display, viewId) : undefined;
  const onBush = (n: DisplayNode) => Object.values(n.placements ?? {}).some((p) => p.kind === 'area');
  let bulbs = 0;
  let runs = 0;
  let counted = 0;
  let approx = false;
  for (const n of Object.values(display.nodes)) {
    if (only && !only.has(n.id)) continue;
    if (n.retired || n.kind !== 'load' || !drawnAsLights(n) || onBush(n)) continue;
    runs++;
    // On one photo, a run drawn in parts counts only the part on it (D89).
    const part = viewId && n.lengthFt === undefined ? partsLengthFt(display, n)?.each.find((e) => e.viewId === viewId) : undefined;
    const len = part ? (part.ft === undefined ? undefined : { ft: part.ft, approx: true }) : lengthOf(display, n, viewId);
    if (!len) continue;
    counted++;
    approx ||= len.approx;
    bulbs += bulbCount(len.ft, spacingInOf(n)) * (n.qty ?? 1);
  }
  return { bulbs, runs, counted, approx };
}

/**
 * What a plan card adds from the photos: a strand's feet measured on a photo (when none is
 * typed) and its bulbs, like the shopping list; and, once the plan has a photo, whether an
 * outlet or a light or prop is on none of them yet.
 */
export function photoNote(display: Display, node: DisplayNode): { text?: string; missing: boolean } {
  const views = display.views ?? [];
  const missing = views.length > 0 && !node.retired && (node.kind === 'outlet' || node.kind === 'load') && !views.some((v) => node.placements?.[v.id]);
  const parts: string[] = [];
  const onBush = Object.values(node.placements ?? {}).some((p) => p.kind === 'area');
  if (node.kind === 'load' && drawnAsLights(node) && !onBush) {
    const len = lengthOf(display, node);
    if (len) {
      if (node.lengthFt === undefined) parts.push(fmtFt(len.ft, true));
      // Per run, like the photo's tag; the photo's total and the shopping list count every copy.
      parts.push(`${plural(bulbCount(len.ft, spacingInOf(node)), 'bulb')}${(node.qty ?? 1) > 1 ? ' each' : ''}`);
    }
  }
  // Strands as counted, and a wire that isn't the usual green (D86).
  if (node.kind === 'load' && drawnAsLights(node)) {
    if (node.strands) parts.push(`${plural(node.strands, 'strand')}${(node.qty ?? 1) > 1 ? ' each' : ''}`);
    const wire = wireOf(node);
    if (wire !== 'green') parts.push(`${wire} wire`);
  }
  if (missing) parts.push('📷 not on a photo');
  return { text: parts.join(' · ') || undefined, missing };
}

export function takeoff(display: Display, opts: TakeoffOptions = {}): TakeoffSection[] {
  // Outline order, outlet by outlet, so IDs read naturally.
  const nodes = clusterMembers(display)
    .flatMap((g) => g.members)
    .map((id) => display.nodes[id])
    .filter((n) => n && !n.retired && (!opts.onlyNew || n.isNew));
  const only = opts.viewId ? photoItems(display, opts.viewId) : undefined;
  if (only) nodes.splice(0, nodes.length, ...nodes.filter((n) => only.has(n.id)));
  const views = (display.views ?? []).filter((v) => !opts.viewId || v.id === opts.viewId);
  const onBush = (n: DisplayNode) => views.some((v) => n.placements?.[v.id]?.kind === 'area');

  // Lights along the house, by type, colours and spacing.
  type RunGroup = {
    item: string;
    style: keyof typeof STYLE_NAME;
    stringer: boolean;
    ft: number;
    approx: boolean;
    bulbs: number;
    perColor: Map<string, number>;
    missing: string[];
    ids: string[];
    /** Stringers: female ends and inline females to fit. */
    males: number;
    females: number;
    /** Strands entered (D86), and which items have them. */
    strands: number;
    counted: string[];
    /** The light line's name with its wire: lightItem. */
    named: { item: string; key: string };
  };
  const runs = new Map<string, RunGroup>();
  // Bushes and trees: one line each.
  const bushes: TakeoffLine[] = [];
  // Zip cord and multi-outlet cords.
  type ZipGroup = { ft: number; approx: boolean; inline: number; ends: number; missing: string[]; ids: string[] };
  const zip = new Map<string, ZipGroup>();
  const cords = new Map<string, { item: string; n: number; ids: string[]; len: number }>();
  const gear = new Map<string, { item: string; n: number; ids: string[] }>();
  const props = new Map<string, { item: string; n: number; ids: string[] }>();
  const count = (m: Map<string, { item: string; n: number; ids: string[] }>, item: string, n: DisplayNode) => {
    const key = item.toLowerCase();
    const g = m.get(key) ?? { item, n: 0, ids: [] };
    g.n += n.qty ?? 1;
    g.ids.push(n.id);
    m.set(key, g);
  };

  for (const n of nodes) {
    if (n.kind === 'load' && drawnAsLights(n) && onBush(n) && areaStyle(n) === 'fan') {
      // A mega tree: strands from the top to the base, each as long as the tree's slant.
      const v = views.find((x) => hasScale(x) && n.placements?.[x.id]?.kind === 'area');
      const pl = v ? n.placements![v.id] : undefined;
      let slant: number | undefined;
      if (v && pl?.kind === 'area' && pl.points.length >= 3) {
        const [a, l, r] = pl.points.map((q) => [q[0] * v.width, q[1] * v.height]);
        slant = lengthFtAlong([a as Pt, [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]], v, scaleOnFor(v, n, pl));
      }
      const k = n.strands ?? MEGA_TREE_STRANDS;
      const named = lightItem(`${n.label} · ${colorsName(bulbColors(n))}`, n);
      bushes.push(
        keep(named, {
          ...named,
          qty: plural(k, 'strand'),
          buy: { n: k, unit: 'strand' },
          detail: slant ? `~${Math.round(slant)} ft each ≈ ${Math.round(slant * k)} ft of lights` : 'measure the photo for the strand length',
          ids: [n.id],
        }),
      );
      continue;
    }
    if (n.kind === 'load' && drawnAsLights(n) && onBush(n)) {
      const size = views.map((v) => (n.placements?.[v.id] ? areaSizeFt(n.placements[v.id], v, scaleOnFor(v, n, n.placements[v.id])) : undefined)).find(Boolean);
      const net = areaStyle(n) === 'net';
      const detail = size
        ? net
          ? `≈ ${plural(Math.max(1, Math.ceil((size.w * size.h) / 24)), '4×6 ft net')}`
          : `about ${Math.round(size.w)} ft across`
        : 'measure the photo for its size';
      const nets = size && net ? Math.max(1, Math.ceil((size.w * size.h) / 24)) : undefined;
      // Strands as counted win over a guess from the photo (D86).
      const strands = n.strands ? n.strands * (n.qty ?? 1) : undefined;
      const named = lightItem(`${n.label} · ${colorsName(bulbColors(n))}`, n, !!strands);
      bushes.push(
        keep(named, {
          ...named,
          qty: strands ? plural(strands, 'strand') : size ? `~${Math.round(size.w)}×${Math.round(size.h)} ft` : '1 bush',
          detail: strands && size ? `~${Math.round(size.w)}×${Math.round(size.h)} ft` : strands ? undefined : detail,
          ids: [n.id],
          buy: strands ? { n: strands, unit: 'strand' } : nets ? { n: nets, unit: 'net' } : { n: 1, unit: 'bush' },
        }),
      );
      continue;
    }
    if (n.kind === 'load' && drawnAsLights(n)) {
      const style = runStyle(n);
      const colors = bulbColors(n);
      const spacing = spacingInOf(n);
      const stringer = isStringer(n);
      const plain = stringer ? `C9 stringer · ${colorsName(colors)} · sockets ${spacing}″ apart` : `${STYLE_NAME[style]} · ${colorsName(colors)} · ${spacing}″ apart`;
      const named = lightItem(plain, n);
      const item = named.item;
      const g: RunGroup = runs.get(item) ?? { item, style, stringer, ft: 0, approx: false, bulbs: 0, perColor: new Map(), missing: [], ids: [], males: 0, females: 0, strands: 0, counted: [], named };
      if (n.strands) {
        g.strands += n.strands * (n.qty ?? 1);
        g.counted.push(n.id);
      }
      if (stringer && n.outputs !== undefined) g.females += n.outputs * (n.qty ?? 1);
      const len = lengthOf(display, n, opts.viewId);
      g.ids.push(n.id);
      if (len) {
        const copies = n.qty ?? 1;
        g.ft += len.ft * copies;
        g.males += copies;
        g.approx ||= len.approx;
        const bulbs = bulbCount(len.ft, spacing) * copies;
        g.bulbs += bulbs;
        // Colours repeat along the run: red, green, blue, red…
        for (let i = 0; i < colors.length; i++) {
          const each = bulbs / copies;
          const k = (Math.floor(each / colors.length) + (i < each % colors.length ? 1 : 0)) * copies;
          g.perColor.set(colors[i], (g.perColor.get(colors[i]) ?? 0) + k);
        }
      } else g.missing.push(n.id);
      runs.set(item, g);
      continue;
    }
    if (n.kind === 'cord' && isRun(n)) {
      // Zip cord comes in green, white…: each colour is bought on its own spool.
      const shade = n.color && n.color !== 'green' ? ` (${n.color})` : '';
      const item = n.subtype === 'spt' ? `SPT-1 zip cord${shade}` : 'Multi-outlet extension cord';
      const g: ZipGroup = zip.get(item) ?? { ft: 0, approx: false, inline: 0, ends: 0, missing: [], ids: [] };
      const len = lengthOf(display, n, opts.viewId);
      if (len) {
        g.ft += len.ft * (n.qty ?? 1);
        g.approx ||= len.approx;
      } else g.missing.push(n.id);
      if (n.outputs !== undefined) {
        g.inline += inlineFemales(n) * (n.qty ?? 1);
        g.ends += n.endFemale !== false ? (n.qty ?? 1) : 0;
      }
      g.ids.push(n.id);
      zip.set(item, g);
      continue;
    }
    if (n.kind === 'cord') {
      const len = n.lengthFt;
      const item = [len !== undefined ? `${Math.round(len)} ft` : 'length not set', n.color ?? ''].filter(Boolean).join(' ') + ' extension cord';
      const key = item.toLowerCase();
      const g = cords.get(key) ?? { item: cap(item), n: 0, ids: [], len: len ?? Infinity };
      g.n += n.qty ?? 1;
      g.ids.push(n.id);
      cords.set(key, g);
      continue;
    }
    if (n.kind === 'splitter' || n.kind === 'smartplug' || n.kind === 'controller') count(gear, n.label || n.kind, n);
    else if (n.kind === 'load') count(props, n.label || 'Item', n);
  }

  const sections: TakeoffSection[] = [];
  // Flagged at take-down: fix or replace before it goes up again (whatever "only new" says).
  const fixes: TakeoffLine[] = clusterMembers(display)
    .flatMap((g) => g.members)
    .map((id) => display.nodes[id])
    .filter((n) => n && n.fix && !n.retired && (!only || only.has(n.id)))
    .map((n) => {
      const len = n.lengthFt !== undefined ? ` ${n.lengthApprox ? '~' : ''}${Math.round(n.lengthFt)} ft` : '';
      return { item: `${n.id} ${n.label}${len}`, qty: 'fix or replace', detail: n.fix, ids: [n.id], buy: { n: 1, unit: 'each' } };
    });
  if (fixes.length) sections.push({ title: 'Fix or replace', lines: fixes });
  // Cords that no longer reach (something was moved after they were sized): fix these first.
  const short = new Map<string, TakeoffLine & { need: number }>();
  for (const v of views) {
    for (const l of wiringLines(display, v)) {
      if (!l.short || (only && !only.has(l.childId))) continue;
      const key = l.via.join('+');
      if ((short.get(key)?.need ?? 0) >= l.short.need) continue;
      const cords = l.via.map((id) => display.nodes[id]);
      const item = cords.length === 1 ? `${cords[0].id} ${cords[0].label} (${l.short.have} ft)` : `${l.via.join(' + ')} (${l.short.have} ft together)`;
      short.set(key, {
        item,
        qty: `needs ~${l.short.need} ft`,
        detail: `to reach ${l.childId} on “${v.name}”${l.short.fix ? ` · use a ${l.short.fix} ft cord` : ''}`,
        ids: [...l.via, l.childId],
        need: l.short.need,
      });
    }
  }
  if (short.size) sections.push({ title: 'Check these cords', lines: [...short.values()].map(({ need: _n, ...line }) => line) });
  if (runs.size)
    sections.push({
      title: 'Lights along the house',
      lines: [...runs.values()].map((g) => {
        const parts: string[] = [];
        if (g.ft > 0) {
          const split = g.perColor.size > 1 ? `: ${[...g.perColor].map(([c, k]) => `${k} ${colorName(c).toLowerCase()}`).join(', ')}` : '';
          const buy = Math.ceil((g.ft * 11) / 10);
          if (g.stringer) {
            // Wire with sockets: bulbs, a male plug per run and the females are extra.
            const spool = SPOOLS_FT.find((x) => x >= buy);
            parts.push(`${plural(g.bulbs, 'bulb')} to buy${split}`);
            parts.push(`wire ~${buy} ft with 10% for corners${spool ? ` (a ${spool} ft spool)` : ''}`);
            parts.push(`${plural(g.males, 'male plug')}${g.females ? ` + ${plural(g.females, 'female')}` : ''}`);
          } else {
            const per = PER_STRING[g.style];
            if (per) parts.push(`≈ ${plural(Math.ceil(g.bulbs / per), `string`)} of ${per} bulbs (${g.bulbs} bulbs)`);
            else if (g.style === 'pathway') parts.push(`≈ ${plural(g.bulbs, 'stake')}${split}`);
            parts.push(`buy ~${buy} ft with 10% for corners`);
          }
        }
        if (g.missing.length) parts.push(`${plural(g.missing.length, 'run')} without a length (${g.missing.join(', ')})`);
        const per = PER_STRING[g.style];
        const buy =
          g.ft <= 0
            ? undefined
            : !g.stringer && per
              ? { n: Math.ceil(g.bulbs / per), unit: 'string' }
              : !g.stringer && g.style === 'pathway'
                ? { n: g.bulbs, unit: 'stake' }
                : { n: Math.ceil((g.ft * 11) / 10), unit: 'ft' };
        // Strands as counted (D86): on every run here, they are what to buy; on some, noted.
        if (!g.stringer && g.counted.length && g.counted.length === g.ids.length) {
          const measured = g.ft > 0 ? `${fmtFt(g.ft, g.approx)} of lights` : undefined;
          return keep(g.named, { item: g.item, qty: plural(g.strands, 'strand'), detail: measured, ids: g.ids, buy: { n: g.strands, unit: 'strand' }, key: `${g.named.key} · by the strand` });
        }
        if (g.counted.length) parts.push(`${plural(g.strands, 'strand')} counted on ${g.counted.join(', ')}`);
        return keep(g.named, { item: g.item, qty: g.ft > 0 ? fmtFt(g.ft, g.approx) : 'length not set', detail: parts.join(' · ') || undefined, ids: g.ids, buy, key: g.named.key });
      }),
    });
  if (bushes.length) sections.push({ title: 'Bushes and trees', lines: bushes });
  if (zip.size)
    sections.push({
      title: 'Zip cord and multi-outlet cords',
      lines: [...zip].map(([item, g]) => {
        const parts: string[] = [];
        if (g.inline || g.ends) parts.push(`${plural(g.inline, 'inline female')} + ${plural(g.ends, 'end female')}`);
        if (g.missing.length) parts.push(`${plural(g.missing.length, 'run')} without a length (${g.missing.join(', ')})`);
        return { item, qty: g.ft > 0 ? fmtFt(g.ft, g.approx) : 'length not set', detail: parts.join(' · ') || undefined, ids: g.ids, buy: g.ft > 0 ? { n: Math.ceil(g.ft), unit: 'ft' } : undefined };
      }),
    });
  if (cords.size)
    sections.push({
      title: 'Extension cords',
      lines: [...cords.values()].sort((a, b) => a.len - b.len).map((g) => ({ item: g.item, qty: `× ${g.n}`, ids: g.ids, buy: { n: g.n, unit: 'cord' } })),
    });
  const each = (g: { item: string; n: number; ids: string[] }): TakeoffLine => ({ item: g.item, qty: `× ${g.n}`, ids: g.ids, buy: { n: g.n, unit: 'each' } });
  if (gear.size) sections.push({ title: 'Splitters, timers and controllers', lines: [...gear.values()].map(each) });
  if (props.size) sections.push({ title: 'Props and other lights', lines: [...props.values()].map(each) });
  // Keys: section and name. Two lines that differ only by wire (once one line) can't share
  // one: the green one keeps it, the other wire gets its full name.
  for (const sec of sections) {
    const taken = new Set<string>();
    const keyOf = (name: string) => `${sec.title}|${name}`.toLowerCase();
    for (const l of sec.lines) if (!otherWire.has(l)) taken.add((l.key = keyOf(l.key ?? l.item)));
    for (const l of sec.lines) {
      if (!otherWire.has(l)) continue;
      const k = keyOf(l.key ?? l.item);
      l.key = taken.has(k) ? keyOf(l.key?.endsWith(' · by the strand') ? `${l.item} · by the strand` : l.item) : k;
      taken.add(l.key);
    }
  }
  return sections;
}

const cents = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

/** The list as plain text, for copying into a note or a message (with costs when priced). */
export function takeoffText(title: string, sections: TakeoffSection[], prices: Record<string, number> = {}): string {
  const out = [`Shopping list · ${title}`];
  for (const s of sections) {
    out.push('', s.title);
    for (const l of s.lines) {
      const price = l.key ? prices[l.key] : undefined;
      const cost = l.buy && price !== undefined ? ` · $${cents(l.buy.n * price)}` : '';
      out.push(`- ${l.item}: ${l.qty}${l.detail ? ` (${l.detail})` : ''}${cost} [${l.ids.join(', ')}]`);
    }
  }
  return out.join('\n') + '\n';
}

/** Rows for a CSV: section, item, quantity, detail, IDs; plus buy, unit, price, cost and bought when priced. */
export function takeoffRows(sections: TakeoffSection[], prices: Record<string, number> = {}, bought: Record<string, boolean> = {}): string[][] {
  const priced = Object.keys(prices).length > 0 || Object.keys(bought).length > 0;
  const head = ['section', 'item', 'quantity', 'detail', 'ids'];
  return [
    priced ? [...head, 'buy', 'unit', 'unit price', 'cost', 'bought'] : head,
    ...sections.flatMap((s) =>
      s.lines.map((l) => {
        const base = [s.title, l.item, l.qty, l.detail ?? '', l.ids.join(' ')];
        if (!priced) return base;
        const price = l.key ? prices[l.key] : undefined;
        const cost = l.buy && price !== undefined ? cents(l.buy.n * price) : '';
        return [...base, l.buy ? String(l.buy.n) : '', l.buy?.unit ?? '', price !== undefined ? cents(price) : '', cost, l.key && bought[l.key] ? 'yes' : ''];
      }),
    ),
  ];
}

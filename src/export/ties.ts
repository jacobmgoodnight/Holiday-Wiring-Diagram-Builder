/**
 * Zip-tie marks (optional, per display; PLAN.md D50, D79): the colour says which outlet, the
 * count which story (1 = ground or first floor, 2 = second story). Ground stakes and trees and
 * bushes can have a colour of their own that blends in (brown, green), and any item can be
 * given its own colour. Pure, and free of the diagram layout so the diagram can use it too.
 */
import { homeLink } from '../model/actions';
import type { Display, DisplayNode, Marks } from '../model/types';

export interface Ties {
  /** Zip-tie colour (an id from TIE_COLORS), when colours are on and the item gets one. */
  color?: string;
  /** How many ties: the story (1 when stories are off). */
  count: number;
}

/** Zip-tie colours sold in mixed packs. Black, white and green blend in with light wire. */
export const TIE_COLORS: { id: string; name: string; hex: string }[] = [
  { id: 'red', name: 'Red', hex: '#dc2626' },
  { id: 'blue', name: 'Blue', hex: '#2563eb' },
  { id: 'yellow', name: 'Yellow', hex: '#facc15' },
  { id: 'orange', name: 'Orange', hex: '#f97316' },
  { id: 'purple', name: 'Purple', hex: '#9333ea' },
  { id: 'white', name: 'White', hex: '#f8fafc' },
  { id: 'black', name: 'Black', hex: '#111827' },
  { id: 'green', name: 'Green', hex: '#16a34a' },
  { id: 'pink', name: 'Pink', hex: '#ec4899' },
  { id: 'gray', name: 'Gray', hex: '#9ca3af' },
  { id: 'brown', name: 'Brown', hex: '#92400e' },
];
export const tieHex = (id: string | undefined) => TIE_COLORS.find((c) => c.id === id)?.hex;
export const tieName = (id: string | undefined) => TIE_COLORS.find((c) => c.id === id)?.name ?? id ?? '';

/** "1st", "2nd", "3rd". */
export const storyName = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/** Places with a colour of their own, over the outlet's. */
export type TiePlace = 'ground' | 'greenery';
export const TIE_PLACES: { id: TiePlace; name: string; short: string; hint: string; color: string }[] = [
  { id: 'ground', name: 'Ground stakes', short: 'stakes', hint: 'pathway stake lights and yard stakes', color: 'brown' },
  { id: 'greenery', name: 'Trees and bushes', short: 'trees', hint: 'trees, bushes, hedges, trunk wraps', color: 'green' },
];

const GREENERY = /\b(trees?|bush(es)?|shrubs?|hedges?|trunks?|evergreens?|palms?)\b/i;

/** Ground stakes (stake lights, yard stakes) or trees and bushes, else undefined. */
export function placeOf(n: DisplayNode): TiePlace | undefined {
  if ((n.kind === 'load' && n.category === 'pathway') || (n.kind === 'splitter' && n.subtype === 'stake')) return 'ground';
  if (n.kind !== 'load') return undefined;
  if (n.category === 'tree') return 'greenery';
  if (Object.values(n.placements ?? {}).some((p) => p.kind === 'area')) return 'greenery';
  if (GREENERY.test(n.label) || n.tags.some((t) => GREENERY.test(t))) return 'greenery';
  return undefined;
}

/** The colour a place rule gives, when that rule is on. */
export const placeColor = (marks: Marks | undefined, place: TiePlace | undefined) => (place && marks?.[place]) || undefined;

/** The outlet an item is powered from (walking up what it plugs into), if any. */
export function outletOf(display: Display, id: string): DisplayNode | undefined {
  const seen = new Set<string>();
  let cur: string | undefined = id;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const n: DisplayNode | undefined = display.nodes[cur];
    if (!n) return undefined;
    if (n.kind === 'outlet') return n;
    const home = homeLink(display, cur);
    cur = home?.kind === 'power' ? home.from : undefined;
  }
  return undefined;
}

/**
 * An item's tie colour without its own choice: its place's colour (ground stakes, trees and
 * bushes) when that rule is on, else its outlet's. Shown as "Auto" when choosing.
 */
export function autoTieColor(display: Display, id: string): { color?: string; from?: TiePlace | 'outlet' } {
  const n = display.nodes[id];
  if (!n || n.kind === 'outlet') return {};
  const place = placeOf(n);
  const pc = placeColor(display.marks, place);
  if (pc) return { color: pc, from: place };
  const oc = outletOf(display, id)?.tieColor;
  return oc ? { color: oc, from: 'outlet' } : {};
}

/** The zip ties an item gets, or undefined when marks are off (outlets get none). */
export function tiesFor(display: Display, id: string): Ties | undefined {
  const m = display.marks;
  const n = display.nodes[id];
  if (!n || n.kind === 'outlet' || (!m?.colors && !m?.stories)) return undefined;
  // Its own colour first, then its place's, then its outlet's.
  const color = m.colors ? (n.tieColor ?? autoTieColor(display, id).color) : undefined;
  if (!m.stories && !color) return undefined;
  return { color, count: m.stories ? Math.max(1, Math.round(n.story ?? 1)) : 1 };
}

/** Matching colors and counts cannot identify a strand without its printed item ID. */
export function tieReview(display: Display, ids = Object.keys(display.nodes)) {
  const missing: string[] = [];
  const groups = new Map<string, string[]>();
  for (const id of new Set(ids)) {
    const n = display.nodes[id];
    if (!n || n.retired || n.kind === 'outlet') continue;
    const t = tiesFor(display, id);
    if (display.marks?.colors && !t?.color) missing.push(id);
    if (!t) continue;
    const key = tiesText(t);
    const group = groups.get(key) ?? [];
    group.push(id);
    groups.set(key, group);
  }
  return { missing, shared: [...groups.values()].filter(g => g.length > 1) };
}

/** Reused and stored equipment may already have physical ties on it. */
export function changedMarks(before: Display, after: Display) {
  if (!before.marks?.colors && !before.marks?.stories) return [];
  return Object.values(before.nodes).flatMap(n => {
    const next = after.nodes[n.id];
    if (!next || next.retired || n.retired || !(n.storage || n.packed || (before.copiedFrom && !n.isNew))) return [];
    const was = tiesText(tiesFor(before,n.id));
    const now = tiesText(tiesFor(after,n.id));
    return was && was !== now ? [n.id + ' · ' + was + ' → ' + (now || 'unmarked')] : [];
  });
}

/** Count physical ties once per item, at both ends of cords. A split run
 * shown on two photos is still one run. Do not assign colors to unmarked items. */
export function tieSupplies(display: Display, ids: string[]) {
  const counts = new Map<string, number>();
  let missing = 0;
  for (const id of new Set(ids)) {
    const node = display.nodes[id];
    if (!node || node.retired || node.kind === 'outlet') continue;
    const mark = tiesFor(display, id);
    if (display.marks?.colors && !mark?.color) missing++;
    if (!mark) continue;
    const key = mark.color ?? '';
    const count = mark.count * (node.qty ?? 1) * (node.kind === 'cord' ? 2 : 1);
    counts.set(key, (counts.get(key) ?? 0) + count);
  }
  return { missing, colors: Array.from(counts, ([color, count]) => ({
    color, count, hex: tieHex(color), name: color ? tieName(color) : 'Any color',
  })) };
}

/** "2 red ties", "1 tie". */
export function tiesText(t: Ties | undefined): string {
  if (!t) return '';
  return `${t.count} ${t.color ? `${tieName(t.color).toLowerCase()} ` : ''}tie${t.count === 1 ? '' : 's'}`;
}

/**
 * The plan diagram's key for zip ties, or undefined when marks are off:
 * "Colour = outlet (brown = stakes, green = trees) · dots = story".
 */
export function tieKeyText(marks: Marks | undefined): string | undefined {
  if (!marks?.colors && !marks?.stories) return undefined;
  const places = TIE_PLACES.filter((p) => placeColor(marks, p.id)).map((p) => `${tieName(placeColor(marks, p.id)).toLowerCase()} = ${p.short}`);
  const parts = [marks.colors ? `Color = outlet${places.length ? ` (${places.join(', ')})` : ''}` : '', marks.stories ? `${marks.colors ? 'dots' : 'Dots'} = story` : ''];
  return parts.filter(Boolean).join(' · ');
}


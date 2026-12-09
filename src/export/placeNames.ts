/**
 * Names that say where a thing goes (D93): one tap gives a drawn run "Garage C9" instead of the
 * preset's "C9 roofline run", so names-first steps and labels read clearly ("Plug Garage C9
 * (L02) into the end of Front eave C9 (L01)"). Offered while an item still has its preset's
 * name or shares its name with something else in the plan. Pure.
 *
 * Some behaviour reads words in the name (a C9 "stringer" is bought by the spool, "net" lights
 * and "bush" wraps are outlined as areas, a "column" wrap is a spiral, "bushes" get green ties),
 * so a place name keeps those words; when it would not, the old name is kept after the place.
 */
import { isStringer } from '../model/graph';
import type { Display, DisplayNode } from '../model/types';
import { areaStyle, isPostWrap } from '../photo/geometry';
import { drawsAsArea } from '../photo/kinds';
import { placeOf } from './ties';

export type PlaceGroup = 'outlet' | 'roof' | 'column' | 'plants' | 'ground' | 'yard';

/** One-tap places, by what kind of thing it is. Plants keep "bush"/"hedge" so they stay areas. */
export const PLACES: Record<PlaceGroup, string[]> = {
  outlet: ['Front porch', 'Garage', 'Left side', 'Right side', 'Back', 'Inside garage'],
  roof: ['Front eave', 'Upper eave', 'Garage', 'Peak', 'Left gable', 'Right gable', 'Porch roof', 'Porch rail', 'Windows'],
  column: ['Left column', 'Right column', 'Porch post', 'Lamp post'],
  plants: ['Left bush', 'Right bush', 'Front bushes', 'Hedge', 'Shrubs'],
  ground: ['Walk', 'Driveway', 'Front bed', 'Left bed', 'Right bed', 'Fence'],
  yard: ['Front yard', 'Porch', 'Door', 'Left side', 'Right side', 'Garage', 'Roof'],
};

/** The presets' names, and the word each keeps after a place ("Garage" + "C9"). */
const DEFAULT_WORD: Record<string, string> = {
  outlet: 'outlet',
  'c9 roofline run': 'C9',
  'c9 stringer (spt-1 + sockets)': 'C9 stringer',
  'c9 stringer': 'C9 stringer',
  'mini-light string': 'minis',
  'icicle lights': 'icicles',
  'net lights (bush)': 'net lights',
  'column wrap': 'wrap',
  'bush wrap (minis)': 'minis',
  'pixel tree': 'pixel tree',
  'mega tree': 'mega tree',
  'lit tree': 'tree',
  wreath: 'wreath',
  'ground stake lights': 'stakes',
  'light-up yard art': 'yard art',
  inflatable: 'inflatable',
  'animated prop': 'prop',
  spotlight: 'spotlight',
  projector: 'projector',
  'spt-1 zip cord': 'zip cord',
  'spt-1 zip cord (white)': 'zip cord',
  'yard stake': 'yard stake',
};

/** A word for things whose name is not a preset's (two items both called "Roofline"). */
const CATEGORY_WORD: Record<string, string> = {
  c9: 'C9',
  mini: 'minis',
  icicle: 'icicles',
  pixel: 'pixels',
  tree: 'tree',
  wreath: 'wreath',
  pathway: 'stakes',
  'yard-art': 'yard art',
  inflatable: 'inflatable',
  prop: 'prop',
  spotlight: 'spotlight',
  projector: 'projector',
};

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Every place, longest first ("Front porch" before "Porch"). */
const ALL_PLACES = [...new Set(Object.values(PLACES).flat())].sort((a, b) => b.length - a.length);

/** The name without a place it was given here ("Garage C9 2" → "C9", "Front bed · Bush wrap" → "Bush wrap"), so a new place replaces it. */
function withoutPlace(label: string): string {
  const clean = label.trim().replace(/\s+/g, ' ');
  for (const p of ALL_PLACES) {
    const lower = clean.toLowerCase();
    const k = p.toLowerCase();
    // The number that kept it apart from another ("Garage C9 2") goes with the old place.
    if (lower.startsWith(`${k} · `)) return clean.slice(k.length + 3).trim();
    if (lower.startsWith(`${k} `)) return clean.slice(k.length + 1).trim().replace(/ \d+$/, '');
  }
  return clean;
}

/** Which places fit it, or undefined for gear (cords, splitters, timers, controllers). */
export function placeGroup(n: DisplayNode): PlaceGroup | undefined {
  if (n.kind === 'outlet') return 'outlet';
  if (n.kind === 'cord') return n.subtype === 'spt' ? 'ground' : undefined;
  if (n.kind === 'splitter') return n.subtype === 'stake' ? 'ground' : undefined;
  if (n.kind !== 'load') return undefined;
  if (isPostWrap(n) || norm(n.label) === 'column wrap') return 'column';
  if (n.category === 'pathway') return 'ground';
  const area = Object.values(n.placements ?? {}).some((p) => p.kind === 'area');
  if (n.category !== 'tree' && (area || drawsAsArea(n))) return 'plants';
  if (n.category === 'c9' || n.category === 'mini' || n.category === 'icicle' || n.category === 'pixel') return 'roof';
  return 'yard';
}

/**
 * The words kept after the place: a preset's short word ("C9", "minis", "net lights",
 * "outlet"), or your own name as it is ("Porch" + "Santa inflatable").
 */
export function placeWord(n: DisplayNode): string {
  const label = withoutPlace(n.label);
  const own = DEFAULT_WORD[norm(label)];
  if (own) return own;
  if (label) return label;
  if (n.kind === 'outlet') return 'outlet';
  if (n.kind === 'cord') return 'zip cord';
  return CATEGORY_WORD[n.category ?? ''] ?? '';
}

/** Still its preset's name (or none). */
export const isDefaultName = (n: DisplayNode) => !n.label.trim() || norm(n.label) in DEFAULT_WORD;

/** What the name decides elsewhere: the same before and after renaming. */
function meaning(n: DisplayNode, label: string): string {
  const m = { ...n, label };
  return [isStringer(m), drawsAsArea(m), areaStyle(m), isPostWrap(m), placeOf(m) ?? ''].join('|');
}

/** "Garage" + "C9" → "Garage C9"; "Left column" + "wrap" → "Left column wrap"; no word doubled. */
function join(place: string, word: string): string {
  if (!word) return place;
  if (norm(place).split(' ').includes(norm(word).split(' ')[0]!)) return `${place} ${word.split(' ').slice(1).join(' ')}`.trim();
  return `${place} ${word}`;
}

/**
 * Its name for a place: "Garage C9", kept apart from other items' names ("Garage C9 2"). When
 * the new name would change what it is (a stringer, an area, a column wrap), the old name stays
 * after the place: "Front bed · Bush wrap (minis)".
 */
export function placeName(display: Display, n: DisplayNode, place: string): string {
  let name = join(place, placeWord(n));
  if (meaning(n, name) !== meaning(n, n.label)) name = n.label.trim() ? `${place} · ${n.label.trim()}` : place;
  const taken = new Set(Object.values(display.nodes).filter((o) => o.id !== n.id && !o.retired).map((o) => norm(o.label)));
  if (!taken.has(norm(name))) return name;
  for (let i = 2; ; i++) if (!taken.has(norm(`${name} ${i}`))) return `${name} ${i}`;
}

/** Places to offer for it, each with the name it would get. */
export function placeChoices(display: Display, n: DisplayNode): { place: string; name: string }[] {
  const group = placeGroup(n);
  return group ? PLACES[group].map((place) => ({ place, name: placeName(display, n, place) })) : [];
}

/** Other items with the same name (not retired, ignoring case and spaces). */
export function sharesName(display: Display, n: DisplayNode): boolean {
  const k = norm(n.label);
  return !!k && Object.values(display.nodes).some((o) => o.id !== n.id && !o.retired && norm(o.label) === k);
}

/** Worth a place name: it has places, and still has its preset's name or shares one. */
export function needsPlace(display: Display, n: DisplayNode): boolean {
  return !n.retired && !!placeGroup(n) && (isDefaultName(n) || sharesName(display, n));
}

/**
 * Names shared by two or more things that take a place name (lights, props, outlets, zip
 * cords), most first: what makes names-first steps hard to tell apart. Only `ids` when given.
 */
export function sameNames(display: Display, ids?: Iterable<string>): { name: string; ids: string[] }[] {
  const pool = ids ? [...ids].map((id) => display.nodes[id]).filter((n): n is DisplayNode => !!n) : Object.values(display.nodes);
  const groups = new Map<string, { name: string; ids: string[] }>();
  for (const n of pool) {
    if (n.retired || !placeGroup(n) || !n.label.trim()) continue;
    const k = norm(n.label);
    if (!groups.has(k)) groups.set(k, { name: n.label.trim(), ids: [] });
    groups.get(k)!.ids.push(n.id);
  }
  return [...groups.values()].filter((g) => g.ids.length > 1).sort((a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name));
}

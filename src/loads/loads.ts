/**
 * Load checks: a planning aid, not an electrical inspection (PLAN.md principle 6, D34, D49).
 *
 *  - Watts roll up from each item to the outlet it is plugged into. Outlets that share a
 *    `circuit` label are one circuit and are summed.
 *  - Amps are at 120 V.
 *  - A circuit is over when its total passes 80% of its breaker (the continuous-load rule:
 *    15 A → 12 A / 1,440 W, 20 A → 16 A / 1,920 W). A breaker not set is taken as 15 A, the
 *    editor's default, and said so.
 *  - Cords, plugs and splitters with a rating (`ratedAmps`) are checked against what goes
 *    through them.
 *  - Numbers are used as typed (watts on a line are the line total, D1), else amps × 120.
 *    Estimates (~) stay estimates and are listed; nothing is presented as measured.
 *  - Every total says where its numbers came from (D82): watts as entered (typed in, from a
 *    label or spec sheet) or estimated (~, a typical value), and ratings from the item's label
 *    or typical for its kind. Neither is checked here.
 *
 * Pure: runs in the Worker and the browser.
 */
import { powerChildren, powerParent } from '../model/graph';
import type { Display, DisplayNode } from '../model/types';
import { wiringLines } from '../photo/geometry';
import { lengthOf } from '../export/takeoff';

export const VOLTS = 120;
/** Continuous loads (holiday lights run for hours) stay at or under 80% of the breaker. */
export const CONTINUOUS_SHARE = 0.8;
/** The editor's default when no breaker is set. */
export const DEFAULT_BREAKER_AMPS = 15;

export const LOAD_DISCLAIMER =
  'Planning aid only, not an electrical inspection. These numbers come from what was typed in or estimated (~), not from measurements. Check the ratings printed on cords, plugs and breakers, and ask a licensed electrician about anything beyond plugging in.';

/**
 * Where a draw comes from: typed in as is (from a label or spec sheet, as far as the app knows)
 * or an estimate (~: a typical value for that kind of item). The app measures and checks neither.
 */
export type DrawBasis = 'entered' | 'estimate';

/** Where a rating comes from: read off the item's label, or typical for its kind (~). */
export type RatingBasis = 'label' | 'typical';

/** What a branch draws: known watts, whether any part is an estimate, and items with no number. */
export interface Draw {
  watts: number;
  approx: boolean;
  /** Items in the branch whose draw is not known (so the real total is higher). */
  unknown: string[];
  /** Items whose watts (or amps) were entered as is. */
  entered: string[];
  /** Items whose watts (or amps) are estimates (~). */
  estimated: string[];
}

export interface OutletLoad {
  id: string;
  label: string;
  draw: Draw;
  circuitKey: string;
}

export interface CircuitLoad {
  key: string;
  /** The circuit label as typed, or the outlet when it has none. */
  name: string;
  /** True when outlets were grouped by a shared `circuit` label. */
  shared: boolean;
  outletIds: string[];
  watts: number;
  approx: boolean;
  unknown: string[];
  amps: number;
  /** Items on the circuit with watts as entered, and with estimated watts (~). */
  entered: string[];
  estimated: string[];
  breakerAmps: number;
  /** No breaker was set on any of its outlets: 15 A assumed. */
  breakerAssumed: boolean;
  /** Its outlets list different breakers (the smallest is used). */
  breakersDiffer: boolean;
  /** 80% of the breaker, in watts. */
  limitWatts: number;
  /** Known watts as a share of the limit (1 = at the limit). */
  share: number;
  over: boolean;
}

export interface RatingCheck {
  id: string;
  label: string;
  ratedAmps: number;
  ratedApprox: boolean;
  /** The rating read off its label, or typical for its kind. */
  ratingBasis: RatingBasis;
  amps: number;
  approx: boolean;
  unknown: string[];
  over: boolean;
}

export type AttentionKind =
  | 'over-circuit'
  | 'over-rating'
  | 'short-cord'
  | 'unplugged'
  | 'unknown-watts'
  | 'breakers-differ'
  | 'estimated'
  | 'unknown-length'
  | 'breaker-assumed';

export interface AttentionItem {
  /** The item to show when tapped (an outlet for a circuit). */
  id: string;
  text: string;
}

export interface Attention {
  kind: AttentionKind;
  /** 'warn': fix before installing; 'check': fill in or confirm; 'note': good to know. */
  severity: 'warn' | 'check' | 'note';
  title: string;
  items: AttentionItem[];
}

export interface LoadReport {
  outlets: OutletLoad[];
  circuits: CircuitLoad[];
  ratings: RatingCheck[];
  attention: Attention[];
  /** Everything plugged in, all outlets. */
  total: Draw;
}

const isPowerSupply = (n: DisplayNode) => n.kind === 'controller' && n.subtype === 'power-supply';

/** Where an item's own draw comes from; undefined when it has none (or none is known). */
export function drawBasis(n: Pick<DisplayNode, 'watts' | 'wattsApprox' | 'amps' | 'ampsApprox'>): DrawBasis | undefined {
  if (n.watts !== undefined) return n.wattsApprox ? 'estimate' : 'entered';
  if (n.amps !== undefined) return n.ampsApprox ? 'estimate' : 'entered';
  return undefined;
}

/** Where an item's rating comes from; undefined when it has none. */
export function ratingBasis(n: Pick<DisplayNode, 'ratedAmps' | 'ratedAmpsApprox'>): RatingBasis | undefined {
  if (n.ratedAmps === undefined) return undefined;
  return n.ratedAmpsApprox ? 'typical' : 'label';
}

/** "3 entered, 2 estimated (~), 1 not known": what a total is made of. */
export function basisText(d: Pick<Draw, 'entered' | 'estimated' | 'unknown'>): string {
  const parts = [
    d.entered.length ? `${d.entered.length} entered` : '',
    d.estimated.length ? `${d.estimated.length} estimated (~)` : '',
    d.unknown.length ? `${d.unknown.length} not known` : '',
  ].filter(Boolean);
  return parts.join(', ');
}

/** "rated 13.0 A (from its label)" or "rated ~13.0 A (typical; check its label)". */
export function ratingText(r: Pick<RatingCheck, 'ratedAmps' | 'ratingBasis'>): string {
  return r.ratingBasis === 'label' ? `rated ${formatAmps(r.ratedAmps)} (from its label)` : `rated ${formatAmps(r.ratedAmps, true)} (typical; check its label)`;
}

/** An item's own draw: typed watts, else typed amps × 120. Devices that pass power on draw nothing. */
function ownDraw(n: DisplayNode): { watts: number; approx: boolean } | 'unknown' | null {
  if (n.retired) return null;
  if (n.watts !== undefined) return { watts: n.watts, approx: !!n.wattsApprox };
  if (n.amps !== undefined) return { watts: n.amps * VOLTS, approx: !!n.ampsApprox };
  return n.kind === 'load' ? 'unknown' : null;
}

export const ampsOf = (watts: number) => watts / VOLTS;
export const limitWattsFor = (breakerAmps: number) => breakerAmps * VOLTS * CONTINUOUS_SHARE;

/** "~1,440 W" */
export function formatWatts(watts: number, approx = false): string {
  return `${approx ? '~' : ''}${Math.round(watts).toLocaleString('en-US')} W`;
}

/** "~12.0 A" */
export function formatAmps(amps: number, approx = false): string {
  return `${approx ? '~' : ''}${amps.toFixed(1)} A`;
}

/** What a node and everything plugged into it draws. */
export function branchDraw(display: Display, id: string, seen = new Set<string>()): Draw {
  const out: Draw = { watts: 0, approx: false, unknown: [], entered: [], estimated: [] };
  if (seen.has(id)) return out; // a power loop (the editor refuses these): count once
  seen.add(id);
  const n = display.nodes[id];
  if (!n) return out;
  const own = ownDraw(n);
  if (own === 'unknown') out.unknown.push(id);
  else if (own) {
    out.watts += own.watts;
    out.approx ||= own.approx;
    (own.approx ? out.estimated : out.entered).push(id);
  }
  // A pixel power supply's watts stand for its low-voltage side, which is not added again.
  if (own && own !== 'unknown' && isPowerSupply(n)) return out;
  for (const link of powerChildren(display, id)) {
    if (!link.to) continue;
    const child = branchDraw(display, link.to, seen);
    out.watts += child.watts;
    out.approx ||= child.approx;
    out.unknown.push(...child.unknown);
    out.entered.push(...child.entered);
    out.estimated.push(...child.estimated);
  }
  return out;
}

const circuitKeyOf = (n: DisplayNode) => (n.circuit?.trim() ? `circuit:${n.circuit.trim().toLowerCase()}` : `outlet:${n.id}`);
const name = (n: DisplayNode) => `${n.id} ${n.label}`.trim();

export function loadReport(display: Display): LoadReport {
  const nodes = Object.values(display.nodes);
  const outlets: OutletLoad[] = nodes
    .filter((n) => n.kind === 'outlet')
    .map((n) => ({ id: n.id, label: n.label, draw: branchDraw(display, n.id), circuitKey: circuitKeyOf(n) }));

  // Circuits: outlets grouped by their circuit label, in outlet order.
  const groups = new Map<string, OutletLoad[]>();
  for (const o of outlets) groups.set(o.circuitKey, [...(groups.get(o.circuitKey) ?? []), o]);
  const circuits: CircuitLoad[] = [...groups].map(([key, members]) => {
    const first = display.nodes[members[0]!.id]!;
    const breakers = [...new Set(members.map((m) => display.nodes[m.id]!.breakerAmps).filter((b): b is number => b !== undefined))];
    const breakerAmps = breakers.length ? Math.min(...breakers) : DEFAULT_BREAKER_AMPS;
    const watts = members.reduce((s, m) => s + m.draw.watts, 0);
    const limitWatts = limitWattsFor(breakerAmps);
    return {
      key,
      name: key.startsWith('circuit:') ? first.circuit!.trim() : name(first),
      shared: key.startsWith('circuit:'),
      outletIds: members.map((m) => m.id),
      watts,
      approx: members.some((m) => m.draw.approx),
      unknown: members.flatMap((m) => m.draw.unknown),
      amps: ampsOf(watts),
      entered: members.flatMap((m) => m.draw.entered),
      estimated: members.flatMap((m) => m.draw.estimated),
      breakerAmps,
      breakerAssumed: breakers.length === 0,
      breakersDiffer: breakers.length > 1,
      limitWatts,
      share: watts / limitWatts,
      over: watts > limitWatts,
    };
  });

  const ratings: RatingCheck[] = nodes
    .filter((n) => n.ratedAmps !== undefined && n.kind !== 'outlet' && n.kind !== 'load')
    .map((n) => {
      const d = branchDraw(display, n.id);
      return {
        id: n.id,
        label: n.label,
        ratedAmps: n.ratedAmps!,
        ratedApprox: !!n.ratedAmpsApprox,
        ratingBasis: ratingBasis(n)!,
        amps: ampsOf(d.watts),
        approx: d.approx,
        unknown: d.unknown,
        over: ampsOf(d.watts) > n.ratedAmps!,
      };
    });

  const attention: Attention[] = [];
  const add = (kind: AttentionKind, severity: Attention['severity'], title: string, items: AttentionItem[]) => {
    if (items.length) attention.push({ kind, severity, title, items });
  };

  add(
    'over-circuit',
    'warn',
    'Over 80% of the breaker',
    circuits
      .filter((c) => c.over)
      .map((c) => ({
        id: c.outletIds[0]!,
        text: `${c.name}: ${formatWatts(c.watts, c.approx)} on a ${c.breakerAmps} A breaker${c.breakerAssumed ? ' (assumed)' : ''}; keep it under ${formatWatts(c.limitWatts)}. Move something to another circuit.`,
      })),
  );
  add(
    'over-rating',
    'warn',
    'More than it is rated for',
    ratings
      .filter((r) => r.over)
      .map((r) => ({ id: r.id, text: `${r.id} ${r.label}: ${formatAmps(r.amps, r.approx)} through it, ${ratingText(r)}.` })),
  );

  // Cords that no longer reach on a photo (something moved after they were sized).
  const short = new Map<string, AttentionItem>();
  for (const view of display.views ?? []) {
    for (const l of wiringLines(display, view)) {
      if (!l.short) continue;
      const key = `${l.via.join('+')}>${l.childId}`;
      if (short.has(key)) continue;
      short.set(key, {
        id: l.via[0] ?? l.childId,
        text: `${l.via.join(' + ')} no longer reaches ${l.childId} on “${view.name}”: ${l.short.have} ft, needs ~${l.short.need} ft.`,
      });
    }
  }
  add('short-cord', 'warn', 'Cords that no longer reach', [...short.values()]);

  const unplugged = nodes.filter((n) => n.kind !== 'outlet' && !n.retired && !powerParent(display, n.id));
  add('unplugged', 'check', 'Not plugged into anything', unplugged.map((n) => ({ id: n.id, text: name(n) })));
  // What the totals are missing, and what is not plugged in yet (it will need power somewhere).
  const missing = new Set([...outlets.flatMap((o) => o.draw.unknown), ...unplugged.flatMap((n) => branchDraw(display, n.id).unknown)]);
  add(
    'unknown-watts',
    'check',
    'Watts not known (totals are at least what is shown)',
    nodes.filter((n) => missing.has(n.id)).map((n) => ({ id: n.id, text: name(n) })),
  );
  add(
    'breakers-differ',
    'check',
    'Shared circuit, different breakers',
    circuits.filter((c) => c.breakersDiffer).map((c) => ({ id: c.outletIds[0]!, text: `${c.name} (${c.outletIds.join(', ')}): the smallest, ${c.breakerAmps} A, is used.` })),
  );

  const estimated: AttentionItem[] = [];
  for (const n of nodes) {
    if (n.retired) continue;
    if (n.watts !== undefined && n.wattsApprox) estimated.push({ id: n.id, text: `${name(n)}: ${formatWatts(n.watts, true)}` });
    else if (n.watts === undefined && n.amps !== undefined && n.ampsApprox) estimated.push({ id: n.id, text: `${name(n)}: ${formatAmps(n.amps, true)}` });
    if (n.ratedAmps !== undefined && n.ratedAmpsApprox) estimated.push({ id: n.id, text: `${name(n)}: ${ratingText({ ratedAmps: n.ratedAmps, ratingBasis: 'typical' })}` });
  }
  add('estimated', 'note', 'Estimates (~), not measured', estimated);
  add(
    'unknown-length',
    'note',
    'Cord length not known',
    nodes.filter((n) => n.kind === 'cord' && !n.retired && !lengthOf(display, n)).map((n) => ({ id: n.id, text: name(n) })),
  );
  add(
    'breaker-assumed',
    'note',
    'Breaker not set: 15 A assumed',
    nodes.filter((n) => n.kind === 'outlet' && n.breakerAmps === undefined).map((n) => ({ id: n.id, text: name(n) })),
  );

  const total: Draw = {
    watts: outlets.reduce((s, o) => s + o.draw.watts, 0),
    approx: outlets.some((o) => o.draw.approx),
    unknown: outlets.flatMap((o) => o.draw.unknown),
    entered: outlets.flatMap((o) => o.draw.entered),
    estimated: outlets.flatMap((o) => o.draw.estimated),
  };
  return { outlets, circuits, ratings, attention, total };
}

/** Things to fix before installing (over 80%, over a rating, cords that no longer reach). */
export function warningCount(report: LoadReport): number {
  return report.attention.filter((a) => a.severity === 'warn').reduce((s, a) => s + a.items.length, 0);
}

/** How many things need attention (warnings and checks; notes are not counted). */
export function attentionCount(report: LoadReport): number {
  return report.attention.filter((a) => a.severity !== 'note').reduce((s, a) => s + a.items.length, 0);
}

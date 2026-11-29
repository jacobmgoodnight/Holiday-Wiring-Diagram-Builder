/**
 * Gear shared across plans (pure). Cords, splitters, smart plugs, timers and controllers are
 * the same physical things in your Christmas and Halloween plans, year after year, so their
 * numbers (C07) belong to the thing: a new one gets a number no plan has used, the same
 * number in two plans means the same thing, and the gear list shows where they disagree.
 * Lights and outlets keep per-plan numbers. Example plans are left out.
 */
import { ActionError, type ActionResult, idHighs } from './actions';
import { formatId } from '../outline/build';
import type { Display, DisplayNode, NodeKind } from './types';
import { ID_PREFIX } from './types';

/** Kinds whose numbers are shared across plans. */
export const GEAR_KINDS: NodeKind[] = ['cord', 'splitter', 'smartplug', 'controller', 'enclosure'];
export const GEAR_PREFIXES = new Set(GEAR_KINDS.map((k) => ID_PREFIX[k]));

export interface PlanRef {
  id: string;
  title: string;
  display: Display;
}

/** An example plan (the one the app starts with) does not count as your gear. */
export const isExample = (d: Pick<Display, 'title'>) => /\(example\)\s*$/i.test(d.title);

/** Highest gear number used in any of these plans (IDs and remembered ones), per prefix. */
export function gearHighs(plans: Pick<PlanRef, 'display'>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { display } of plans) {
    if (isExample(display)) continue;
    for (const [p, n] of Object.entries(idHighs(display))) if (GEAR_PREFIXES.has(p)) out[p] = Math.max(out[p] ?? 0, n);
  }
  return out;
}

/**
 * The plan, also steering clear of gear numbers other plans use: new gear gets a number no
 * plan has (it is remembered with the plan from then on). Returns the same object when
 * nothing changes.
 */
export function withGearHighs(display: Display, highs: Record<string, number>): Display {
  if (isExample(display)) return display;
  const own = idHighs(display);
  const add: Record<string, number> = {};
  for (const [p, n] of Object.entries(highs)) if (n > (own[p] ?? 0)) add[p] = n;
  if (!Object.keys(add).length) return display;
  return { ...display, idHigh: { ...(display.idHigh ?? {}), ...add } };
}

/** "25 ft green cord", "3-way splitter". */
export function gearSummary(n: DisplayNode): string {
  const len = n.lengthFt !== undefined ? `${n.lengthApprox ? '~' : ''}${Math.round(n.lengthFt)} ft ` : '';
  return `${len}${n.label || n.kind}`.trim();
}

/** What makes two plans' items the same thing: kind, type, length and colour (or the name). */
function spec(n: DisplayNode): string {
  const len = n.lengthFt !== undefined ? String(Math.round(n.lengthFt)) : '';
  const basis = len || n.color ? `${len}|${n.color ?? ''}` : n.label.trim().toLowerCase();
  return `${n.kind}|${n.subtype ?? ''}|${basis}`;
}

export interface GearUse {
  planId: string;
  planTitle: string;
  node: DisplayNode;
}

export interface GearItem {
  id: string;
  uses: GearUse[];
  /** The plans disagree about what it is. */
  clash: boolean;
}

/** Every piece of gear across your plans, by number, with the plans using it. */
export function gearList(plans: PlanRef[]): GearItem[] {
  const byId = new Map<string, GearUse[]>();
  for (const p of plans) {
    if (isExample(p.display)) continue;
    for (const n of Object.values(p.display.nodes)) {
      if (!GEAR_PREFIXES.has(n.id[0]) || n.retired) continue;
      byId.set(n.id, [...(byId.get(n.id) ?? []), { planId: p.id, planTitle: p.title, node: n }]);
    }
  }
  return [...byId]
    .map(([id, uses]) => ({ id, uses, clash: new Set(uses.map((u) => spec(u.node))).size > 1 }))
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

/** Gear from other plans that is not in this one (to plug in again, number and all). */
export function gearElsewhere(plans: PlanRef[], display: Display): GearItem[] {
  return gearList(plans.filter((p) => p.id !== display.id)).filter((g) => !display.nodes[g.id] && !g.clash);
}

/** The next gear number no plan has used. */
export function nextGearId(kind: NodeKind, highs: Record<string, number>, display: Display): string {
  const p = ID_PREFIX[kind];
  return formatId(p, Math.max(highs[p] ?? 0, idHighs(display)[p] ?? 0) + 1);
}

/**
 * Give an item a new number in this plan (what plugs into it, and notes, follow it). Its old
 * number is remembered so it is not handed out again here.
 */
export function renumberNode(display: Display, id: string, newId: string): ActionResult {
  if (!display.nodes[id]) throw new ActionError(`No item ${id}`);
  if (display.nodes[newId]) throw new ActionError(`${newId} is already in this plan`);
  if (newId[0] !== id[0]) throw new ActionError(`${newId} is not the same kind of number as ${id}`);
  const d: Display = structuredClone(display);
  const n = d.nodes[id];
  delete d.nodes[id];
  d.nodes[newId] = { ...n, id: newId };
  for (const l of d.links) {
    if (l.from === id) l.from = newId;
    if (l.to === id) l.to = newId;
  }
  for (const c of d.comments) if (c.parent === id) c.parent = newId;
  const high = idHighs(display);
  d.idHigh = { ...(d.idHigh ?? {}), [id[0]]: Math.max(high[id[0]] ?? 0, Number(newId.slice(1)) || 0) };
  return { display: d, nodeId: newId };
}

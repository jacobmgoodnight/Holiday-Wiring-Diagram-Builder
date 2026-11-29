/**
 * Storage bins (pure): what goes in each bin, from each item's storage spot ("Bin 3",
 * "Garage shelf"). Spots that differ only in case or spaces are the same bin.
 */
import { clusterMembers } from '../diagram/layout';
import type { Display, DisplayNode } from '../model/types';
import { photoItems } from './takeoff';

export interface Bin {
  /** As first written. */
  name: string;
  /** Item ids, in plan order. */
  items: string[];
  packed: number;
}

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Things that get packed: everything but outlets and retired items, in plan order. */
function packables(display: Display, viewId?: string): DisplayNode[] {
  const only = viewId ? photoItems(display, viewId) : undefined;
  return clusterMembers(display)
    .flatMap((g) => g.members)
    .map((id) => display.nodes[id])
    .filter((n) => n && n.kind !== 'outlet' && !n.retired && (!only || only.has(n.id)));
}

/** Bins in natural order (Bin 2 before Bin 10), and the items with no bin yet. */
export function binsOf(display: Display, opts: { viewId?: string } = {}): { bins: Bin[]; loose: string[] } {
  const byKey = new Map<string, Bin>();
  const loose: string[] = [];
  for (const n of packables(display, opts.viewId)) {
    const spot = n.storage?.trim();
    if (!spot) {
      loose.push(n.id);
      continue;
    }
    const b = byKey.get(key(spot)) ?? { name: spot.replace(/\s+/g, ' '), items: [], packed: 0 };
    b.items.push(n.id);
    if (n.packed) b.packed++;
    byKey.set(key(spot), b);
  }
  const bins = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  return { bins, loose };
}

/** Item ids whose storage spot is this bin (however it was typed). */
export function itemsInBin(display: Display, name: string): string[] {
  return Object.values(display.nodes)
    .filter((n) => n.storage && key(n.storage) === key(name))
    .map((n) => n.id);
}

/** The next free "Bin N" name. */
export function nextBinName(display: Display): string {
  const used = new Set(binsOf(display).bins.map((b) => key(b.name)));
  let n = 1;
  while (used.has(`bin ${n}`)) n++;
  return `Bin ${n}`;
}

/** Items matching a search (ID, name, where it goes, bin), with their bin. */
export function whereIs(display: Display, query: string): { id: string; bin?: string }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return packables(display)
    .filter((n) => [n.id, n.label, n.location, n.storage, n.labelText].some((s) => s?.toLowerCase().includes(q)))
    .map((n) => ({ id: n.id, bin: n.storage?.trim() || undefined }));
}

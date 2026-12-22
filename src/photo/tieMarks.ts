/**
 * Where zip-tie marks go on a photo (PLAN.md D81), pure: beside each placed item's plug end,
 * under its number badge. Only when asked for (the take-down install sheet) and never at night,
 * so Save picture and pictures made for mockups stay clean.
 */
import { type Ties, tiesFor } from '../export/ties';
import type { Display, Placement, PhotoView } from '../model/types';
import { toPx } from './geometry';

/** Where an item's badge goes: a marker's top right, or by the plug end of a run. */
export function badgeAt(p: Placement, view: PhotoView, u: number): [number, number] {
  if (p.kind === 'point') {
    const [x, y] = toPx([p.x, p.y], view);
    return [x + 20 * u, y - 20 * u];
  }
  // Runs and bushes carry their label above the plug end: the badge goes just below it.
  const [x, y] = toPx(p.points[0], view);
  return [x - 10 * u, y + 16 * u];
}

/** Under an item's number badge (or where it would be). */
export function tieMarkAt(p: Placement, view: PhotoView, u: number): [number, number] {
  const [x, y] = badgeAt(p, view, u);
  return [x - 10 * u, y + 24 * u];
}

export interface TieMarkSpot {
  id: string;
  ties: Ties;
  at: [number, number];
}

/** The marks to draw on a photo: none unless `ties` is asked for, and none at night. */
export function tieMarks(display: Display, view: PhotoView, opts: { night: boolean; ties?: boolean; only?: string }, u: number): TieMarkSpot[] {
  if (!opts.ties || opts.night) return [];
  const out: TieMarkSpot[] = [];
  for (const n of Object.values(display.nodes)) {
    if (n.retired) continue;
    if (opts.only && n.id !== opts.only) continue;
    const p = n.placements?.[view.id];
    const ties = p ? tiesFor(display, n.id) : undefined;
    if (p && ties) out.push({ id: n.id, ties, at: tieMarkAt(p, view, u) });
  }
  return out;
}

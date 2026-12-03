/**
 * What the photo shows of the wiring (pure, photo pixels): the order items are drawn in, each
 * run's plug and females, where one strand plugs straight into the next, and the plugs beside
 * placed items. The editor decides when they show; this works out what and where.
 */
import { powerParent } from '../model/graph';
import type { Display, DisplayNode, Placement, PhotoView } from '../model/types';
import { type Pt, type SocketSpot, runSocketSpots, shapePx, toPx } from './geometry';
import { hasPlug } from './plugTargets';

export interface Placed {
  node: DisplayNode;
  placement: Placement;
}

/** Items on this photo, bushes underneath, then runs, markers on top; the selected item last in its layer. */
export function placedOn(display: Display, viewId: string, selectedId?: string): Placed[] {
  const out: Placed[] = [];
  for (const n of Object.values(display.nodes)) {
    const p = n.placements?.[viewId];
    if (p) out.push({ node: n, placement: p });
  }
  const layer = (p: Placement) => (p.kind === 'area' ? 0 : p.kind === 'path' ? 1 : 2);
  return out.sort((a, b) => layer(a.placement) - layer(b.placement) || Number(a.node.id === selectedId) - Number(b.node.id === selectedId));
}

export interface RunConnectors {
  runId: string;
  /** Its females (inline and end). */
  spots: SocketSpot[];
  /** The plug (male) end: its first point, and the next one (it points away from the run). */
  plug?: [Pt, Pt];
  /** Plugged straight into the female where it starts (end to end): one joined connector shows there. */
  joined?: boolean;
}

/**
 * Plugs and females of the runs on this photo: every run (`all`), just `only`, or none.
 * A strand plugged into the female it starts on (end to end) is marked `joined`.
 */
export function runConnectors(display: Display, view: PhotoView, which: { all?: boolean; only?: string }): RunConnectors[] {
  const out: RunConnectors[] = [];
  for (const n of Object.values(display.nodes)) {
    if (!which.all && n.id !== which.only) continue;
    const spots = runSocketSpots(display, n.id, view) ?? [];
    const pl = n.placements?.[view.id];
    const shape = pl?.kind === 'path' ? shapePx(pl, view, n.smooth) : undefined;
    const plug: [Pt, Pt] | undefined = shape && shape.length > 1 ? [shape[0], shape[1]] : undefined;
    if (spots.length || plug) out.push({ runId: n.id, spots, plug });
  }
  const near = 0.012 * Math.max(view.width, view.height);
  for (const r of out) {
    const parent = r.plug && powerParent(display, r.runId);
    if (!parent || !r.plug) continue;
    const spot = (out.find((o) => o.runId === parent.from)?.spots ?? runSocketSpots(display, parent.from, view) ?? []).find((sp) => sp.childId === r.runId);
    if (spot && Math.hypot(spot.at[0] - r.plug[0][0], spot.at[1] - r.plug[0][1]) <= near) r.joined = true;
  }
  return out;
}

export interface ItemPlug {
  id: string;
  /** The item's centre. */
  center: Pt;
  /** Where its plug is drawn: down and to the right of the marker. */
  at: Pt;
  /** Not plugged into anything yet. */
  loose: boolean;
}

/** The plug beside a placed item (inflatable, prop, splitter, timer), `r` photo pixels out. */
export function itemPlugFor(display: Display, view: PhotoView, p: Placed, r: number): ItemPlug | undefined {
  if (p.placement.kind !== 'point' || !hasPlug(p.node)) return undefined;
  const c = toPx([p.placement.x, p.placement.y], view);
  return { id: p.node.id, center: c, at: [c[0] + 0.95 * r, c[1] + 0.95 * r], loose: !powerParent(display, p.node.id) };
}

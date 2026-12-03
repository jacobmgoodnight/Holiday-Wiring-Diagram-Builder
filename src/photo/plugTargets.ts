/**
 * What a plug dropped on the photo plugs into (pure, photo pixels).
 *
 * A dragged plug lands on the nearest outlet, splitter, smart plug or cord marker, or open female
 * on a run, within reach of the finger (reach shrinks as you zoom in: `k` is the zoom); on a zip
 * cord, a new female goes where it is dropped. Never into itself or anything it powers.
 */
import { subtreeIds } from '../model/actions';
import { spliceable, unusedSockets } from '../model/graph';
import type { Display, DisplayNode, PhotoView } from '../model/types';
import { prettyPort } from '../diagram/layout';
import { type Pt, nearestOnPolyline, runSocketSpots, shapePx, toPx } from './geometry';

/** What a dragged plug would plug into: an outlet or splitter, or a female on a run. `full`: a splitter with no free outlet. */
export type PlugTarget = { id: string; port?: string; at: Pt; name: string; full?: boolean };

/** Reach, in screen pixels, for a marker, an open female and a point on a zip cord. */
export const PLUG_REACH = { marker: 28, female: 24, zip: 16 };

/** Items with a plug of their own on the photo (an outlet is the wall; a tote holds things). */
export const hasPlug = (n: DisplayNode) => n.kind !== 'outlet' && n.kind !== 'enclosure';

/** Free outlets on a splitter, smart plug or cord, when it says how many it has. */
export const freeOutlets = (d: Display, n: DisplayNode) => (n.outputs !== undefined && n.kind !== 'load' ? unusedSockets(d, n.id) : undefined);

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Where `runId`'s plug, dropped at `p`, would plug in; undefined when nothing is in reach. */
export function plugTargetAt(display: Display, view: PhotoView, runId: string, p: Pt, k: number): PlugTarget | undefined {
  const blocked = subtreeIds(display, runId); // itself, and what it powers
  let best: { t: PlugTarget; d: number } | undefined;
  const consider = (t: PlugTarget, d: number, max: number) => {
    if (d <= max && (!best || d < best.d)) best = { t, d };
  };
  for (const n of Object.values(display.nodes)) {
    if (blocked.has(n.id)) continue;
    const pl = n.placements?.[view.id];
    if (pl?.kind === 'point' && n.kind !== 'load') {
      const at = toPx([pl.x, pl.y], view);
      const free = freeOutlets(display, n);
      const name = free === undefined || free === 0 ? n.id : `${n.id} · ${free} free`;
      consider({ id: n.id, at, name, full: free === 0 }, dist(at, p), PLUG_REACH.marker / k);
    } else if (pl?.kind === 'path') {
      for (const sp of runSocketSpots(display, n.id, view) ?? []) {
        if (sp.childId) continue;
        consider({ id: n.id, port: sp.port, at: sp.at, name: `${n.id} ${prettyPort(sp.port)}` }, dist(sp.at, p), PLUG_REACH.female / k);
      }
      if (spliceable(n)) {
        // A zip cord: a new female goes in where it is plugged.
        const near = nearestOnPolyline(shapePx(pl, view, n.smooth)!, p);
        consider({ id: n.id, at: near.at, name: `${n.id} (new female)` }, dist(near.at, p), PLUG_REACH.zip / k);
      }
    }
  }
  return best?.t;
}

/**
 * A run tapped while choosing what an item plugs into: the socket to use. A zip cord takes no
 * socket (a female goes where the item is nearest); another run, its open female nearest the tap.
 */
export function portForTap(display: Display, view: PhotoView, runId: string, tap: Pt): string | undefined {
  if (spliceable(display.nodes[runId])) return undefined;
  const open = (runSocketSpots(display, runId, view) ?? []).filter((x) => !x.childId);
  return open.sort((a, b) => dist(a.at, tap) - dist(b.at, tap))[0]?.port;
}

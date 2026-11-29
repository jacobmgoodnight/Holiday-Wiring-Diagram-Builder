/**
 * Suggested roof edges (pure): long straight edges in the upper part of the photo (rakes,
 * peaks, ridges, gutters), offered while drawing lights so one tap adds a whole edge. Tuned
 * on real house photos.
 *
 * Pixels whose edges run the same way grow into regions (a simple line-segment detector);
 * each long, thin region becomes a segment. Near-vertical ones (walls, downspouts) and ones
 * low in the photo (cars, fences) are left out or ranked down; edges with sky just above them
 * (the outline of the roof) rank first. The drip edge and the trim board under it come out as
 * one segment, as wide as both.
 */
import type { EdgeMap } from './edges';
import type { Pt } from './geometry';

export interface RoofSegment {
  /** Ends, in photo pixels (left end first). */
  a: Pt;
  b: Pt;
  /** Sky just above it: part of the roof's outline. */
  sky: boolean;
  score: number;
}

const SEED = 0.45;
const GROW = 0.25;
const TOL = (22.5 * Math.PI) / 180;
const MAX_WIDTH = 4.5;
const MAX_TILT = 62;

const cache = new WeakMap<EdgeMap, RoofSegment[]>();

/** The best roof-edge candidates in a photo, best first (worked out once per photo). */
export function roofSegments(map: EdgeMap, max = 14): RoofSegment[] {
  const hit = cache.get(map);
  if (hit) return hit.slice(0, max);
  const { w, h, mag, nx, ny, scale } = map;
  const ang = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) ang[i] = Math.atan2(nx[i], -ny[i]); // along the edge
  const diff = (a: number, b: number) => {
    const d = Math.abs(a - b) % Math.PI;
    return Math.min(d, Math.PI - d);
  };

  // Sky: smooth pixels reachable from the top row.
  const sky = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++)
    if (mag[x] < 0.15) {
      sky[x] = 1;
      stack.push(x);
    }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = yy * w + xx;
      if (!sky[j] && mag[j] < 0.15) {
        sky[j] = 1;
        stack.push(j);
      }
    }
  }

  const seeds: number[] = [];
  for (let i = 0; i < w * h; i++) if (mag[i] >= SEED) seeds.push(i);
  seeds.sort((a, b) => mag[b] - mag[a]);
  const used = new Uint8Array(w * h);
  const minLen = 0.05 * Math.max(w, h);
  const out: RoofSegment[] = [];
  for (const s of seeds) {
    if (used[s]) continue;
    // Grow a region of pixels whose edge runs the same way as the region so far.
    let cx = Math.cos(2 * ang[s]);
    let cy = Math.sin(2 * ang[s]);
    let ra = ang[s];
    const region = [s];
    used[s] = 1;
    for (let k = 0; k < region.length && region.length < 6000; k++) {
      const i = region[k];
      const x = i % w;
      const y = (i - x) / w;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx;
          if (used[j] || mag[j] < GROW || diff(ang[j], ra) > TOL) continue;
          used[j] = 1;
          region.push(j);
          cx += Math.cos(2 * ang[j]);
          cy += Math.sin(2 * ang[j]);
          ra = Math.atan2(cy, cx) / 2;
        }
    }
    if (region.length < 12) continue;
    // Fit a line along the region (its principal axis).
    let mx = 0;
    let my = 0;
    let ms = 0;
    for (const i of region) {
      mx += i % w;
      my += Math.floor(i / w);
      ms += mag[i];
    }
    mx /= region.length;
    my /= region.length;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const i of region) {
      const x = (i % w) - mx;
      const y = Math.floor(i / w) - my;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
    }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    let t0 = Infinity;
    let t1 = -Infinity;
    let perp = 0;
    for (const i of region) {
      const x = (i % w) - mx;
      const y = Math.floor(i / w) - my;
      const t = x * ux + y * uy;
      t0 = Math.min(t0, t);
      t1 = Math.max(t1, t);
      perp += (y * ux - x * uy) ** 2;
    }
    const len = t1 - t0;
    if (len < minLen || Math.sqrt(perp / region.length) > MAX_WIDTH) continue;
    const tilt = Math.abs((th * 180) / Math.PI);
    if (Math.min(tilt, 180 - tilt) > MAX_TILT || my > 0.8 * h) continue;
    let a: Pt = [mx + ux * t0, my + uy * t0];
    let b: Pt = [mx + ux * t1, my + uy * t1];
    if (a[0] > b[0]) [a, b] = [b, a];
    // Sky just above it, along most of its length?
    let skyN = 0;
    for (let k = 1; k <= 9; k++) {
      const px = Math.round(a[0] + ((b[0] - a[0]) * k) / 10);
      const py = a[1] + ((b[1] - a[1]) * k) / 10;
      for (const off of [5, 8, 11]) {
        const yy = Math.round(py - off);
        if (yy >= 0 && sky[yy * w + px]) {
          skyN++;
          break;
        }
      }
    }
    const onSky = skyN >= 5;
    const score = len * (ms / region.length) * (onSky ? 2.5 : 1) * (my > 0.55 * h ? 0.5 : 1);
    out.push({ a, b, sky: onSky, score });
  }
  const all = joinPieces(out, 0.02 * Math.max(w, h))
    .map((s) => ({ ...s, a: [s.a[0] * scale, s.a[1] * scale] as Pt, b: [s.b[0] * scale, s.b[1] * scale] as Pt }))
    .sort((p, q) => q.score - p.score);
  cache.set(map, all);
  return all.slice(0, max);
}

/**
 * Pieces of one straight edge (a rake broken by a vent, a branch or a change of shade) joined
 * into one: lined up within a few pixels and a few degrees, with at most `gap` between them.
 */
export function joinPieces(segs: RoofSegment[], gap: number): RoofSegment[] {
  const out = segs.slice();
  const dir = (s: RoofSegment) => Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
  const fits = (s: RoofSegment, t: RoofSegment) => {
    let d = Math.abs(dir(s) - dir(t)) % Math.PI;
    d = Math.min(d, Math.PI - d);
    if (d > (4 * Math.PI) / 180) return false;
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1;
    const ux = (s.b[0] - s.a[0]) / len;
    const uy = (s.b[1] - s.a[1]) / len;
    const along = (q: Pt) => (q[0] - s.a[0]) * ux + (q[1] - s.a[1]) * uy;
    const off = (q: Pt) => Math.abs((q[1] - s.a[1]) * ux - (q[0] - s.a[0]) * uy);
    if (off(t.a) > 3 || off(t.b) > 3) return false;
    const [t0, t1] = [along(t.a), along(t.b)].sort((x, y) => x - y);
    return t0 <= len + gap && t1 >= -gap;
  };
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < out.length && !again; i++)
      for (let j = i + 1; j < out.length && !again; j++) {
        if (!fits(out[i], out[j]) && !fits(out[j], out[i])) continue;
        // The two ends farthest apart, left end first.
        const ends = [out[i].a, out[i].b, out[j].a, out[j].b];
        let best: [Pt, Pt] = [ends[0], ends[1]];
        for (const p of ends) for (const q of ends) if (Math.hypot(p[0] - q[0], p[1] - q[1]) > Math.hypot(best[0][0] - best[1][0], best[0][1] - best[1][1])) best = [p, q];
        const [a, b] = best[0][0] <= best[1][0] ? best : [best[1], best[0]];
        out[i] = { a, b, sky: out[i].sky || out[j].sky, score: out[i].score + out[j].score };
        out.splice(j, 1);
        again = true;
      }
  }
  return out;
}

/**
 * What tapping a suggested edge adds to a run: both ends (from the end nearer the run so far),
 * or just the far end when the near one is where the run already ends.
 */
export function segmentToAdd(seg: Pick<RoofSegment, 'a' | 'b'>, last: Pt | undefined, joinPx: number): Pt[] {
  if (!last) return [seg.a, seg.b];
  const da = Math.hypot(seg.a[0] - last[0], seg.a[1] - last[1]);
  const db = Math.hypot(seg.b[0] - last[0], seg.b[1] - last[1]);
  const [near, far] = da <= db ? [seg.a, seg.b] : [seg.b, seg.a];
  return Math.min(da, db) <= joinPx ? [far] : [near, far];
}

import { nearestOnPolyline, pointAlong, polylineLength, type Pt, type WiringLine } from './geometry';

export interface FieldPin {
  id: string;
  label: string;
  at: Pt;
  path?: Pt[];
}

/** Same quadratic curve as cablePath. An automatic cord has no placement of its own. */
export function cablePin({ from, to }: WiringLine, t: number): Pt {
  const sag = Math.min(Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.18, 400);
  return [
    from[0] + t * (to[0] - from[0]),
    from[1] + t * (to[1] - from[1]) + 2 * t * (1 - t) * sag,
  ];
}

interface Badge extends FieldPin {
  x: number;
  y: number;
  half: number;
}

/** Work in print units so the layout is independent of camera resolution.
 * Reserve the plug locations first. Fit nearby badges before looking farther
 * away, drawing a leader back to the actual plug when the label moves. */
export function fieldBadges(pins: FieldPin[], width: number, height: number, u: number): Badge[] {
  const anchors = pins.map(({id, label, at, path}) => {
    // Separate runs that start at the same plug. Keep the pointer on its own
    // run and close enough to the beginning to show which end to connect.
    const shared = path && pins.some(p => p.id !== id && Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) < 10 * u);
    const [x, y] = shared ? pointAlong(path, Math.min(0.35, 40 * u / (polylineLength(path) || 1))) : at;
    return { id, label, path, at: [x / u, y / u] as Pt };
  });
  const out: Badge[] = [];
  const w = width / u, h = height / u;
  for (const pin of anchors) {
    const half = Math.max(12, pin.label.length * 4.2 + 5);
    const [ax, ay] = pin.at;
    let best: Badge | undefined;
    let bestScore = Infinity;
    const path = pin.path;
    // Prefer the space below horizontal runs, then spread out around tight clusters.
    for (let r = 23; r <= Math.hypot(w, h) && r < bestScore; r += 10) {
      const count = Math.ceil(2 * Math.PI * r / 10);
      for (let i = 0; i < count; i++) {
        const angle = 2 * Math.PI * i / count;
        const x = Math.min(w - half - 3, Math.max(half + 3, ax + r * Math.sin(angle)));
        const y = Math.min(h - 15, Math.max(15, ay + r * Math.cos(angle)));
        if (out.some(b => Math.abs(x - b.x) < half + b.half + 5 && Math.abs(y - b.y) < 29)) continue;
        const coversPlug = anchors.some(p => Math.abs(x - p.at[0]) < half + 4 && Math.abs(y - p.at[1]) < 16);
        let score = Math.hypot(x - ax, y - ay) + (coversPlug ? 45 : 0) + Math.abs(x - ax) * 0.1 + (y < ay ? 1 : 0);
        if (path && score < bestScore) {
          const [px, py] = nearestOnPolyline(path, [x * u, y * u]).at;
          if (Math.abs(x - px / u) < half + 4 && Math.abs(y - py / u) < 16) score += 20;
        }
        if (score < bestScore) {
          bestScore = score;
          best = { ...pin, x, y, half };
        }
      }
    }
    // If the image is completely full, the checklist still carries every item.
    if (best) out.push(best);
  }
  return out;
}

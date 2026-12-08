/**
 * Shapes for common decorations (pure, photo pixels): an outline around a window or door
 * from two corners, an arch from its feet, a wrap up a post or trunk from bottom to top,
 * and a mega tree (a fan of strands) from its top and the two sides of its base.
 */
import type { Pt } from './geometry';

export type DrawShape = 'free' | 'outline' | 'arch' | 'wrap';

/** Taps each shape needs. */
export const SHAPE_TAPS: Record<Exclude<DrawShape, 'free'>, number> = { outline: 2, arch: 2, wrap: 2 };

export const SHAPE_HINT: Record<DrawShape, string> = {
  free: 'Tap along the house',
  outline: 'Tap two opposite corners of the window or door',
  arch: 'Tap the two feet of the arch',
  wrap: 'Tap the bottom, then the top of the post or trunk',
};

/** A closed outline starting (and plugging in) at the first corner tapped. */
export function outlinePoints(a: Pt, b: Pt): Pt[] {
  return [a, [b[0], a[1]], b, [a[0], b[1]], a];
}

/** A half-ellipse arch from foot `a` to foot `b`, as tall as half its width, bulging up. */
export function archPoints(a: Pt, b: Pt, steps = 16): Pt[] {
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  // Perpendicular to the feet, on the upper side of the photo.
  let n: Pt = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  if (n[1] > 0) n = [-n[0], -n[1]];
  const h = len / 2;
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (Math.PI * i) / steps;
    out.push([m[0] + (a[0] - m[0]) * Math.cos(t) + n[0] * h * Math.sin(t), m[1] + (a[1] - m[1]) * Math.cos(t) + n[1] * h * Math.sin(t)]);
  }
  return out;
}

/**
 * How far apart the turns of a wrap are drawn, in post widths (D88). Drawn turns are only a
 * picture: the length counts the lights round the post (`WRAP_LENGTH_PER_FT`), however many
 * are drawn, so a wrap reads as a tidy spiral instead of a dense zigzag.
 */
export const WRAP_DRAWN_PITCH = 2.5;

/**
 * A wrap up a post or trunk from `bottom` to `top`, stored as where the spiral crosses from
 * side to side. Width is about an eighth of the height (a porch post or a small trunk).
 */
export function wrapPoints(bottom: Pt, top: Pt, width?: number): Pt[] {
  const len = Math.hypot(top[0] - bottom[0], top[1] - bottom[1]);
  if (len < 1) return [bottom, top];
  const w = width ?? Math.max(len / 8, 6);
  const along: Pt = [(top[0] - bottom[0]) / len, (top[1] - bottom[1]) / len];
  const side: Pt = [-along[1], along[0]];
  const half = (w * WRAP_DRAWN_PITCH) / 2; // half a turn between crossings
  const crossings = Math.max(2, Math.round(len / half));
  const out: Pt[] = [];
  for (let i = 0; i <= crossings; i++) {
    const d = (len * i) / crossings;
    const s = (i % 2 === 0 ? -1 : 1) * (w / 2);
    out.push([bottom[0] + along[0] * d + side[0] * s, bottom[1] + along[1] * d + side[1] * s]);
  }
  return out;
}

/** A drawn wrap's post: its axis, bottom to top, and its width (photo pixels). */
export interface WrapAxis {
  bottom: Pt;
  top: Pt;
  width: number;
}

/**
 * The post a wrap goes round, from where its spiral crosses side to side (any number of
 * crossings, so wraps drawn before D88 with a turn every 1.5 widths read the same).
 */
export function wrapAxis(points: Pt[]): WrapAxis | undefined {
  if (points.length < 3) return undefined;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const a = mid(points[0], points[1]);
  const z = mid(points[points.length - 2], points[points.length - 1]);
  const len = Math.hypot(z[0] - a[0], z[1] - a[1]);
  if (len < 1) return undefined;
  const u: Pt = [(z[0] - a[0]) / len, (z[1] - a[1]) / len];
  // The ends: the first and last crossings, brought onto the axis.
  const onAxis = (p: Pt): Pt => {
    const t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
    return [a[0] + u[0] * t, a[1] + u[1] * t];
  };
  let across = 0;
  for (let i = 1; i < points.length; i++) across += Math.abs((points[i][0] - points[i - 1][0]) * u[1] - (points[i][1] - points[i - 1][1]) * u[0]);
  const width = across / (points.length - 1);
  // A straight line has no post to go round.
  return width < 0.5 ? undefined : { bottom: onAxis(points[0]), top: onAxis(points[points.length - 1]), width };
}

/**
 * The drawn spiral of a wrap: a smooth wave across the front of the post, a turn every
 * `WRAP_DRAWN_PITCH` widths, starting on the same side as its first crossing (D88).
 */
export function wrapSpiral({ bottom, top, width }: WrapAxis, firstSide = -1): Pt[] {
  const len = Math.hypot(top[0] - bottom[0], top[1] - bottom[1]);
  if (len < 1) return [bottom, top];
  const along: Pt = [(top[0] - bottom[0]) / len, (top[1] - bottom[1]) / len];
  const side: Pt = [-along[1], along[0]];
  const halves = Math.max(1, Math.round((2 * len) / (width * WRAP_DRAWN_PITCH)));
  const steps = halves * 12;
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const d = (len * i) / steps;
    const s = firstSide * Math.cos((Math.PI * i) / 12) * (width / 2);
    out.push([bottom[0] + along[0] * d + side[0] * s, bottom[1] + along[1] * d + side[1] * s]);
  }
  return out;
}

/** The points of a shape once it has all its taps (photo pixels), or undefined until then. */
export function shapePoints(shape: Exclude<DrawShape, 'free'>, taps: Pt[]): Pt[] | undefined {
  if (taps.length < SHAPE_TAPS[shape]) return undefined;
  const [a, b] = taps;
  if (shape === 'outline') return outlinePoints(a, b);
  if (shape === 'arch') return archPoints(a, b);
  return wrapPoints(a, b);
}

/** Mega tree strands, apex to base: `n` lines from the top to points across the base. */
export function megaTreeStrands(apex: Pt, left: Pt, right: Pt, n = 16): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    out.push([apex, [left[0] + (right[0] - left[0]) * t, left[1] + (right[1] - left[1]) * t]]);
  }
  return out;
}

/** Strands on a mega tree (the common 16). */
export const MEGA_TREE_STRANDS = 16;

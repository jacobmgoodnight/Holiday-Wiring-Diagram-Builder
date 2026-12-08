/** Photo overlay geometry and look (pure). Placements are stored as 0..1 fractions. */
import { homeLink } from '../model/actions';
import { isRun, powerChildren, runSockets, socketLabels } from '../model/graph';
import type { Display, DisplayNode, Placement, PhotoView } from '../model/types';
import { clusterMembers } from '../diagram/layout';
import { drawnAsLights, type RunStyle, runStyle } from './kinds';
import { type WrapAxis, wrapAxis, wrapSpiral } from './shapes';

export { DRAWN_CATEGORIES, drawnAsLights, drawsAsArea, type RunStyle, runStyle } from './kinds';

export type Pt = [number, number];

export const toPx = (p: Pt, v: Pick<PhotoView, 'width' | 'height'>): Pt => [p[0] * v.width, p[1] * v.height];
export const toFrac = (p: Pt, v: Pick<PhotoView, 'width' | 'height'>): Pt => [clamp01(p[0] / v.width), clamp01(p[1] / v.height)];
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function polylineLength(points: Pt[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return len;
}

/** Scale from a line drawn over something of known length. */
export function feetPerPxFrom(a: Pt, b: Pt, feet: number, view: Pick<PhotoView, 'width' | 'height'>): number | undefined {
  const px = polylineLength([toPx(a, view), toPx(b, view)]);
  return px > 0 && feet > 0 ? feet / px : undefined;
}

// ---- House and yard scales

/** Which scale a length on the photo uses: the house (walls, roof) or the yard (the ground). */
export type ScaleOn = 'house' | 'yard';

type ScaleView = Pick<PhotoView, 'width' | 'height' | 'feetPerPx' | 'yard'>;

/** The photo has a scale (house or yard). */
export const hasScale = (view: Pick<PhotoView, 'feetPerPx' | 'yard'>) => !!(view.feetPerPx || view.yard);

/**
 * Feet per photo pixel at row `y` (pixels). The house scale is the same everywhere; the yard
 * scale grows towards the horizon (k / (y − h)), or is a constant from one measurement.
 * Each falls back on the other when only one was measured.
 */
export function fppAt(view: ScaleView, y: number, on: ScaleOn = 'house'): number | undefined {
  const yd = view.yard;
  if (yd && (on === 'yard' || !view.feetPerPx)) {
    if (yd.k !== undefined && yd.h !== undefined) {
      const row = on === 'yard' ? y : yd.ground; // the house stands where the yard starts
      return yd.k / Math.max(row - yd.h, 0.02 * view.height);
    }
    return yd.c;
  }
  return view.feetPerPx;
}

/** Feet along a polyline (pixels), with the scale changing along it in the yard. */
export function lengthFtAlong(points: Pt[], view: ScaleView, on: ScaleOn = 'house'): number | undefined {
  if (!hasScale(view)) return undefined;
  let ft = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    // Short pieces, so the yard scale can change along the way.
    const n = on === 'yard' && view.yard?.k !== undefined ? Math.max(1, Math.ceil(len / 12)) : 1;
    for (let j = 0; j < n; j++) ft += (len / n) * (fppAt(view, y0 + ((y1 - y0) * (j + 0.5)) / n, on) ?? 0);
  }
  return ft;
}

/** The lowest row of a placement on the photo (its base). */
function baseRow(placement: Placement, view: Pick<PhotoView, 'width' | 'height'>): number {
  if (placement.kind === 'point') return placement.y * view.height;
  const ys = placement.points.map((p) => p[1] * view.height);
  // A run: where most of it is; a bush or tree: where it stands.
  return placement.kind === 'area' ? Math.max(...ys) : ys.reduce((a, b) => a + b, 0) / ys.length;
}

/**
 * Whether an item measures with the house or the yard scale: as set on the item, else the
 * yard when it sits at or below the yard's ground line (bushes, stakes, cords across the
 * lawn), else the house (rooflines, windows). Always the house without a yard scale.
 */
export function scaleOnFor(view: Pick<PhotoView, 'width' | 'height' | 'yard'>, node: Pick<DisplayNode, 'scaleOn'> | undefined, placement: Placement | undefined): ScaleOn {
  if (!view.yard) return 'house';
  if (node?.scaleOn) return node.scaleOn;
  return placement && baseRow(placement, view) >= view.yard.ground ? 'yard' : 'house';
}

/** The scale for points on the photo (a cord between two spots): the yard if either is in it. */
export function scaleOnForPoints(view: Pick<PhotoView, 'yard'>, ...pts: Pt[]): ScaleOn {
  return view.yard && pts.some((p) => p[1] >= view.yard!.ground) ? 'yard' : 'house';
}

/** Evenly spaced points along a polyline (pixel space), starting at its first point. */
export function pointsAlong(points: Pt[], spacing: number): Pt[] {
  if (!points.length) return [];
  if (spacing <= 0) return [points[0]];
  const out: Pt[] = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    let d = spacing - carry;
    while (d <= seg) {
      const t = d / seg;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      d += spacing;
    }
    carry = seg - (d - spacing);
  }
  return out.slice(0, 2000);
}

export const WARM = '#ffcf6e';
export const COOL = '#eef6ff';
const NAMED: [RegExp, string][] = [
  [/\bwarm\b/, WARM],
  [/\b(cool|pure|bright) white\b/, COOL],
  [/\bred\b/, '#ff3b30'],
  [/\bgreen\b/, '#30d158'],
  [/\bblue\b/, '#3a8bff'],
  [/\b(purple|violet)\b/, '#bf5af2'],
  [/\borange\b/, '#ff9f0a'],
  [/\b(pink)\b/, '#ff6fb5'],
  [/\b(yellow|gold)\b/, '#ffd60a'],
  [/\bwhite\b/, COOL],
];
/** Classic multicolour: red, green, blue, orange, yellow. */
const MULTI = ['#ff3b30', '#30d158', '#3a8bff', '#ff9f0a', '#ffd60a'];

/** Bulb colour choices offered when drawing and in an item's details. */
export const PALETTES: { id: string; name: string; colors: string[] }[] = [
  { id: 'warm', name: 'Warm white', colors: [WARM] },
  { id: 'cool', name: 'Cool white', colors: [COOL] },
  { id: 'multi', name: 'Multicolor', colors: MULTI },
  { id: 'red', name: 'Red', colors: ['#ff3b30'] },
  { id: 'green', name: 'Green', colors: ['#30d158'] },
  { id: 'blue', name: 'Blue', colors: ['#3a8bff'] },
  { id: 'purple', name: 'Purple', colors: ['#bf5af2'] },
  { id: 'orange', name: 'Orange', colors: ['#ff9f0a'] },
  { id: 'redwhite', name: 'Red & white', colors: ['#ff3b30', COOL] },
  { id: 'redgreen', name: 'Red & green', colors: ['#ff3b30', '#30d158'] },
  { id: 'rgw', name: 'Red, green & white', colors: ['#ff3b30', '#30d158', COOL] },
  { id: 'bluewhite', name: 'Blue & white', colors: ['#3a8bff', COOL] },
];

/** The palette these colours match, if any. */
export function paletteOf(colors: string[]): string | undefined {
  const key = colors.join(',').toLowerCase();
  return PALETTES.find((p) => p.colors.join(',').toLowerCase() === key)?.id;
}

/** Bulb colours for a light item, from its words (cycle through the list along the run). */
export function bulbColors(node: Pick<DisplayNode, 'label' | 'category' | 'color'> & { bulbColors?: string[] }): string[] {
  if (node.bulbColors?.length) return node.bulbColors;
  const t = node.label.toLowerCase();
  if (/\b(multi|multicolou?r|rainbow)\b/.test(t) || node.category === 'pixel') return MULTI;
  // "warm white" is one colour, not warm plus white: match bare "white" only outside it.
  const bare = t.replace(/\b(warm|cool|pure|bright) white\b/g, '$1');
  const found = NAMED.filter(([re], i) => (i === NAMED.length - 1 ? re.test(bare) : re.test(t))).map(([, c]) => c);
  if (/\b(red and white|candy ?cane)\b/.test(t)) return ['#ff3b30', COOL];
  if (found.length) return [...new Set(found)].slice(0, 3);
  if (node.color) {
    const c = NAMED.find(([re]) => re.test(node.color!));
    if (c && node.color !== 'black' && node.color !== 'brown' && node.color !== 'grey') return [c[1]];
  }
  return [WARM];
}


/** Drawn as a run on the photo: lights, and SPT zip cord or multi-outlet cords with females. */
export function drawnAsRun(node: Pick<DisplayNode, 'kind' | 'category' | 'subtype'>): boolean {
  return drawnAsLights(node) || (node.kind === 'cord' && isRun(node));
}


/** Default bulb spacing in inches: C9/C7 and ground stakes 12", minis and icicles 4". */
export const DEFAULT_SPACING_IN: Record<RunStyle, number> = { c9: 12, pathway: 12, mini: 4, icicle: 4, pixel: 4, plain: 12 };

export function spacingInOf(node: Pick<DisplayNode, 'category' | 'spacingIn'>): number {
  return node.spacingIn && node.spacingIn > 0 ? node.spacingIn : DEFAULT_SPACING_IN[runStyle(node)];
}

/**
 * One foot on the photo in pixels: real once the scale is known (at row `y` for the yard),
 * else 1% of the photo.
 */
export function footPx(view: Pick<PhotoView, 'width' | 'height' | 'feetPerPx' | 'yard'>, y?: number, on: ScaleOn = 'house'): number {
  const fpp = fppAt(view, y ?? view.height / 2, on);
  return fpp ? 1 / fpp : Math.max(view.width, view.height) / 100;
}

/** Spacing between bulbs, in photo pixels: real spacing when the scale is known (at row `y`). */
export function bulbSpacingPx(node: Pick<DisplayNode, 'category' | 'spacingIn'>, view: Pick<PhotoView, 'width' | 'height' | 'feetPerPx' | 'yard'>, y?: number, on: ScaleOn = 'house'): number {
  return Math.max(2, (spacingInOf(node) / 12) * footPx(view, y, on));
}

/** About how many bulbs fit on a run of this length (one at each end). */
export function bulbCount(lengthFt: number, spacingIn: number): number {
  return lengthFt > 0 && spacingIn > 0 ? Math.floor((lengthFt * 12) / spacingIn + 1e-9) + 1 : 0;
}

// ---- Curves

/**
 * Rounded corners: each corner becomes a curve that cuts inside it (like a cable or a row of
 * ground stakes turning a corner), reaching up to halfway along the segments on either side,
 * so a few taps make one smooth curve. Ends stay put; `closed` rounds every corner of a ring.
 */
export function smoothPath(points: Pt[], closed = false, steps = 10): Pt[] {
  const n = points.length;
  if (n < 3) return points.slice();
  const out: Pt[] = [];
  const corner = (prev: Pt, p: Pt, next: Pt) => {
    const d1 = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    const d2 = Math.hypot(next[0] - p[0], next[1] - p[1]);
    if (!d1 || !d2) {
      out.push(p);
      return;
    }
    const r = Math.min(d1, d2) / 2;
    const a: Pt = [p[0] + ((prev[0] - p[0]) * r) / d1, p[1] + ((prev[1] - p[1]) * r) / d1];
    const b: Pt = [p[0] + ((next[0] - p[0]) * r) / d2, p[1] + ((next[1] - p[1]) * r) / d2];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const m = 1 - t;
      out.push([m * m * a[0] + 2 * m * t * p[0] + t * t * b[0], m * m * a[1] + 2 * m * t * p[1] + t * t * b[1]]);
    }
  };
  if (closed) {
    for (let i = 0; i < n; i++) corner(points[(i - 1 + n) % n], points[i], points[(i + 1) % n]);
    out.push(out[0]);
    return out;
  }
  out.push(points[0]);
  for (let i = 1; i < n - 1; i++) corner(points[i - 1], points[i], points[i + 1]);
  out.push(points[n - 1]);
  return out;
}

/**
 * The drawn shape of a placement in photo pixels: a run (smoothed when asked), or the closed,
 * always-rounded outline of a lit bush. Undefined for a point.
 */
export function shapePx(placement: Placement, view: Pick<PhotoView, 'width' | 'height'>, smooth?: boolean): Pt[] | undefined {
  if (placement.kind === 'point') return undefined;
  const px = placement.points.map((p) => toPx(p, view));
  if (placement.kind === 'area') return smoothPath(px, true);
  // A wrap is drawn as a tidy spiral round its post, whatever crossings it was stored with (D88).
  const post = placement.wrap ? wrapAxis(px) : undefined;
  if (post) return wrapSpiral(post, wrapSide(px[0], post));
  return smooth ? smoothPath(px) : px;
}

/** Length of a drawn run in feet, or undefined until the photo has a scale. */
export function runLengthFt(placement: Placement, view: PhotoView, smooth?: boolean, on: ScaleOn = scaleOnFor(view, undefined, placement)): number | undefined {
  if (placement.kind !== 'path' || !hasScale(view)) return undefined;
  if (placement.wrap) {
    const ft = wrapLengthFt(placement.points.map((p) => toPx(p, view)), view, on);
    if (ft !== undefined) return ft;
  }
  return lengthFtAlong(shapePx(placement, view, smooth)!, view, on);
}

/** Which side of its post a wrap starts on: -1 or 1. */
function wrapSide(p: Pt, { bottom, top }: WrapAxis): number {
  return (p[0] - bottom[0]) * -(top[1] - bottom[1]) + (p[1] - bottom[1]) * (top[0] - bottom[0]) >= 0 ? 1 : -1;
}

/**
 * Feet of lights in a wrap up a post (D85, D88): the post's height times the lights round it
 * per foot of height, a turn every 1.5 post widths. It comes from the post, not from how many
 * turns are drawn. Undefined without a scale, or for points that are not a wrap.
 */
export function wrapLengthFt(pointsPx: Pt[], view: ScaleView, on: ScaleOn = 'house'): number | undefined {
  const post = wrapAxis(pointsPx);
  if (!post) return undefined;
  const ft = lengthFtAlong([post.bottom, post.top], view, on);
  return ft === undefined ? undefined : ft * WRAP_LENGTH_PER_FT;
}

/** Feet of lights per foot of post, a turn every 1.5 widths: round half a turn while rising 0.75 widths. */
export const WRAP_LENGTH_PER_FT = Math.hypot(Math.PI, 1.5) / 1.5;

/** A column or post wrap: drawing it starts in 🌀 Wrap (D85). */
export const isPostWrap = (n: Pick<DisplayNode, 'kind' | 'category' | 'label'>): boolean =>
  drawnAsLights(n) && /\b(columns?|pillars?|posts?)\b/i.test(n.label);

/** Width and height of a lit bush in feet (at its base, in the yard), once the photo has a scale. */
export function areaSizeFt(placement: Placement, view: PhotoView, on: ScaleOn = scaleOnFor(view, undefined, placement)): { w: number; h: number } | undefined {
  if (placement.kind !== 'area' || !hasScale(view)) return undefined;
  const b = bounds(shapePx(placement, view)!);
  const fpp = fppAt(view, b.y1, on) ?? 0;
  return { w: (b.x1 - b.x0) * fpp, h: (b.y1 - b.y0) * fpp };
}

export function bounds(points: Pt[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

export function insidePolygon(p: Pt, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Nearest point on a polyline, and how far along it that is (0..1). */
export function nearestOnPolyline(points: Pt[], p: Pt): { at: Pt; along: number } {
  if (points.length < 2) return { at: points[0] ?? p, along: 0 };
  const total = polylineLength(points) || 1;
  let best = { at: points[0], along: 0, d: Infinity };
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, ((p[0] - x0) * dx + (p[1] - y0) * dy) / len2)) : 0;
    const q: Pt = [x0 + dx * t, y0 + dy * t];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best.d) best = { at: q, along: (walked + Math.sqrt(len2) * t) / total, d };
    walked += Math.sqrt(len2);
  }
  return { at: best.at, along: best.along };
}

/** The point a fraction (0..1) of the way along a polyline. */
export function pointAlong(points: Pt[], along: number): Pt {
  if (points.length < 2) return points[0] ?? [0, 0];
  let left = Math.min(1, Math.max(0, along)) * polylineLength(points);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (left <= seg && seg > 0) return [x0 + ((x1 - x0) * left) / seg, y0 + ((y1 - y0) * left) / seg];
    left -= seg;
  }
  return points[points.length - 1];
}

/**
 * Where a run's `n` inline females sit (0..1 along it): the stored positions in order, and
 * any others spread evenly after the last stored one.
 */
export function tapPositions(placement: Placement, n: number): number[] {
  if (n <= 0) return [];
  const given = placement.kind === 'path' ? (placement.taps ?? []).slice(0, n) : [];
  const out = [...given];
  const last = given.length ? given[given.length - 1] : 0;
  const m = n - given.length;
  for (let k = 1; k <= m; k++) out.push(last + ((1 - last) * k) / (m + 1));
  return out;
}

export interface SocketSpot {
  /** Socket name: tap1, tap2… or end. */
  port: string;
  /** Photo pixels. */
  at: Pt;
  /** 0..1 along the run. */
  along: number;
  /** Inline females only: 0 for tap1. */
  index?: number;
  /** What is plugged in there. */
  childId?: string;
}

/**
 * The females of a run drawn on this photo: inline ones at their positions, the end one at
 * the end. Undefined when it is not drawn here as a run or its socket count is unknown.
 */
export function runSocketSpots(display: Display, nodeId: string, view: PhotoView): SocketSpot[] | undefined {
  const node = display.nodes[nodeId];
  const placement = node?.placements?.[view.id];
  if (!placement || placement.kind !== 'path') return undefined;
  const names = runSockets(node);
  if (!names) return undefined;
  const shape = shapePx(placement, view, node.smooth)!;
  const tapNames = names.filter((x) => x !== 'end');
  // A run drawn in parts: this photo's own females, numbered on from the parts before; the end
  // female only on the last part (D89).
  const part = partTaps(node, tapNames.length)?.get(view.id);
  const parts = runParts(node);
  const pos = part ? part.positions : tapPositions(placement, tapNames.length);
  const here = part ? tapNames.slice(part.offset, part.offset + pos.length) : tapNames;
  const ends = names.includes('end') && (!parts || !parts.includes(view.id) || parts[parts.length - 1] === view.id) ? ['end'] : [];
  const labels = socketLabels(display, nodeId);
  const plugged = new Map<string, string>();
  for (const l of powerChildren(display, nodeId)) {
    const lab = labels.get(l.id);
    if (lab && l.to) plugged.set(lab, l.to);
  }
  return [
    ...here.map((port, i) => ({ port, at: pointAlong(shape, pos[i]), along: pos[i], index: i, childId: plugged.get(port) })),
    ...ends.map((port) => ({ port, at: shape[shape.length - 1], along: 1, childId: plugged.get(port) })),
  ];
}

// ---- A run drawn in parts across photos (D89)

/** A run drawn in parts: its photos in order from the plug end (two or more), or undefined. */
export function runParts(node: Pick<DisplayNode, 'parts' | 'placements'> | undefined): string[] | undefined {
  const parts = (node?.parts ?? []).filter((v, i, all) => all.indexOf(v) === i && node?.placements?.[v]?.kind === 'path');
  return parts.length >= 2 ? parts : undefined;
}

/**
 * The inline females on each part of a run drawn in parts: where they are along that part,
 * and how many come before it. Each part keeps its own spots; any more than the parts have
 * spots for go on the last part, spread out.
 */
export function partTaps(node: DisplayNode, n: number): Map<string, { offset: number; positions: number[] }> | undefined {
  const parts = runParts(node);
  if (!parts) return undefined;
  const out = new Map<string, { offset: number; positions: number[] }>();
  let used = 0;
  parts.forEach((v, i) => {
    const pl = node.placements![v];
    const own = i === parts.length - 1 ? n - used : Math.min(pl.kind === 'path' ? (pl.taps?.length ?? 0) : 0, n - used);
    out.set(v, { offset: used, positions: tapPositions(pl, Math.max(0, own)) });
    used += Math.max(0, own);
  });
  return out;
}

/** The photo a socket of a run drawn in parts is on (the end female is on the last part). */
export function partWithSocket(node: DisplayNode, port: string | undefined): string | undefined {
  const parts = runParts(node);
  if (!parts) return undefined;
  if (port === 'end') return parts[parts.length - 1];
  const m = /^tap(\d+)$/.exec(port ?? '');
  if (!m) return parts[0];
  const k = Number(m[1]) - 1;
  for (const [v, p] of partTaps(node, inlineCount(node))!) if (k >= p.offset && k < p.offset + p.positions.length) return v;
  return parts[parts.length - 1];
}

const inlineCount = (node: DisplayNode) => (runSockets(node) ?? []).filter((x) => x !== 'end').length;

/**
 * The feet of a run drawn in parts: each part's, and their sum (undefined while a part's photo
 * has no scale).
 */
export function partsLengthFt(display: Pick<Display, 'views'>, node: DisplayNode): { ft?: number; each: { viewId: string; ft?: number }[] } | undefined {
  const parts = runParts(node);
  if (!parts) return undefined;
  const each = parts.map((viewId) => {
    const view = display.views?.find((v) => v.id === viewId);
    const p = node.placements![viewId];
    return { viewId, ft: view ? runLengthFt(p, view, node.smooth, scaleOnFor(view, node, p)) : undefined };
  });
  return { ft: each.every((e) => e.ft !== undefined) ? each.reduce((s, e) => s + e.ft!, 0) : undefined, each };
}

/**
 * The photo a run just drawn here would carry on from, if it is one strand going on round the
 * house: the last part of a run already drawn in parts, else another photo it is drawn on.
 */
export function partBefore(display: Pick<Display, 'views'>, node: DisplayNode, viewId: string): PhotoView | undefined {
  const parts = runParts(node);
  if (parts?.includes(viewId)) return undefined;
  const id = parts ? parts[parts.length - 1] : display.views?.find((v) => v.id !== viewId && node.placements?.[v.id]?.kind === 'path')?.id;
  return display.views?.find((v) => v.id === id);
}

/** "Front → Left side": the photos of a run drawn in parts, in order. */
export function partNames(display: Pick<Display, 'views'>, node: DisplayNode): string {
  return (runParts(node) ?? []).map((v) => display.views?.find((x) => x.id === v)?.name ?? '?').join(' → ');
}

/** The photo where an item's plug is: the first part of a run drawn in parts, else the first photo it is on. */
export function plugView(display: Pick<Display, 'views'>, node: DisplayNode, prefer?: string): string | undefined {
  const parts = runParts(node);
  if (parts) return parts[0];
  if (prefer && node.placements?.[prefer]) return prefer;
  return display.views?.find((v) => node.placements?.[v.id])?.id;
}

/**
 * The photo where `link` (out of `parentId`) plugs in: the part with that socket for a run
 * drawn in parts, else this photo when the parent is on it, else the first photo it is on.
 * Undefined when the parent is on no photo.
 */
export function socketView(display: Display, parentId: string, linkId: string, viewId: string): string | undefined {
  const parent = display.nodes[parentId];
  if (!parent?.placements) return undefined;
  if (runParts(parent)) return partWithSocket(parent, socketLabels(display, parentId).get(linkId));
  return plugView(display, parent, viewId);
}

/** The nearest open female on any run on this photo, within `maxPx` of `p`. */
export function nearestOpenSocket(display: Display, view: PhotoView, p: Pt, maxPx: number, exclude?: string): { parent: string; port: string; at: Pt } | undefined {
  let best: { parent: string; port: string; at: Pt; d: number } | undefined;
  for (const n of Object.values(display.nodes)) {
    if (n.id === exclude) continue;
    for (const s of runSocketSpots(display, n.id, view) ?? []) {
      if (s.childId) continue;
      const d = Math.hypot(s.at[0] - p[0], s.at[1] - p[1]);
      if (d <= maxPx && (!best || d < best.d)) best = { parent: n.id, port: s.port, at: s.at, d };
    }
  }
  return best && { parent: best.parent, port: best.port, at: best.at };
}

/**
 * Feet between two photo points (a rough figure: the photo is flat, the house is not). In the
 * yard the scale follows the depth along the way.
 */
export function gapFt(a: Pt, b: Pt, view: Pick<PhotoView, 'width' | 'height' | 'feetPerPx' | 'yard'>, on: ScaleOn = scaleOnForPoints(view, a, b)): number {
  if (!hasScale(view)) return Math.hypot(b[0] - a[0], b[1] - a[1]) / footPx(view);
  return lengthFtAlong([a, b], view, on) ?? 0;
}

/** Common outdoor extension cord lengths. */
export const CORD_SIZES_FT = [3, 6, 9, 15, 25, 40, 50, 75, 100];

/** The shortest common cord that spans a gap, with some slack for going around things. */
export function cordFor(gap: number): number {
  const need = cordNeed(gap);
  return CORD_SIZES_FT.find((s) => s >= need) ?? Math.ceil(need / 50) * 50;
}

export type AreaStyle = 'net' | 'wrap' | 'fan';

/** Net lights make a diamond mesh; a mega tree is a fan of strands; anything else is wrapped. */
export function areaStyle(node: Pick<DisplayNode, 'label' | 'category'>): AreaStyle {
  if (/\bmega ?tree\b/i.test(node.label)) return 'fan';
  return /\bnet\b/i.test(node.label) || node.category === 'icicle' ? 'net' : 'wrap';
}

/** Small deterministic jitter, so wrapped bulbs stay put between renders. */
const jitter = (i: number, j: number, salt: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/**
 * Bulbs covering a closed outline. Net: a diamond lattice `spacing` apart (every `stride`th
 * node when zoomed out). Wrap: a jittered grid in a back-and-forth order, like a string
 * woven through the branches. Capped so a huge bush cannot stall the page.
 */
export function areaBulbs(ring: Pt[], spacing: number, style: AreaStyle, max = 1500): Pt[] {
  if (ring.length < 3 || spacing <= 0) return [];
  const b = bounds(ring);
  const out: Pt[] = [];
  if (style === 'net') {
    const h = spacing / Math.SQRT2; // lattice nodes are `spacing` apart along the mesh
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    const span = Math.ceil(Math.max(b.x1 - b.x0, b.y1 - b.y0) / h / 2) + 1;
    for (let j = -span; j <= span; j++) {
      for (let i = -span; i <= span; i++) {
        if ((i + j) % 2 !== 0) continue;
        const p: Pt = [cx + i * h, cy + j * h];
        if (insidePolygon(p, ring)) out.push(p);
        if (out.length >= max) return out;
      }
    }
    return out;
  }
  const rows = Math.max(1, Math.round((b.y1 - b.y0) / spacing));
  const cols = Math.max(1, Math.round((b.x1 - b.x0) / spacing));
  for (let j = 0; j <= rows; j++) {
    const row: Pt[] = [];
    for (let i = 0; i <= cols; i++) {
      const p: Pt = [b.x0 + i * spacing + jitter(i, j, 1) * spacing * 0.8, b.y0 + j * spacing + jitter(i, j, 2) * spacing * 0.8];
      if (insidePolygon(p, ring)) row.push(p);
    }
    out.push(...(j % 2 ? row.reverse() : row));
    if (out.length >= max) return out.slice(0, max);
  }
  return out;
}

// ---- Wiring

/** Cable colours for cord colour words. */
const CABLE: Record<string, string> = {
  green: '#2f6b3a',
  orange: '#f07f1a',
  black: '#1d1d1f',
  white: '#ececec',
  brown: '#6b4a2b',
  yellow: '#efc300',
  blue: '#2f6fd6',
  red: '#cc2b2b',
  grey: '#8a8f98',
  gray: '#8a8f98',
  clear: '#d9e3e6',
};
export const WIRE_COLORS = ['green', 'white', 'black', 'brown'] as const;

export function cableColor(word: string | undefined): string | undefined {
  return word ? CABLE[word.toLowerCase()] : undefined;
}

/** Wire colour of a light run (default green, like most C9 stringers and minis). */
export function wireColorOf(node: Pick<DisplayNode, 'wireColor' | 'color'>): string {
  return cableColor(node.wireColor) ?? cableColor(node.color) ?? CABLE.green;
}

/** Where a cable leaves an item: a marker's centre, or the plug end (first point) of a run or bush. */
export function plugPoint(p: Placement, view: Pick<PhotoView, 'width' | 'height'>): Pt {
  return toPx(p.kind === 'point' ? [p.x, p.y] : p.points[0], view);
}

export interface WiringLine {
  childId: string;
  parentId: string;
  /** Photo pixels: where it plugs in on the parent (socket end, inline female, marker). */
  from: Pt;
  /** Photo pixels: the child's plug. */
  to: Pt;
  /** Cable colour: the unplaced cord in between, or the child's own lead. */
  color: string;
  /** Cords in between that are not on the photo, e.g. ["C01"]. */
  via: string[];
  /** Straight-line length in feet, once the photo has a scale. */
  lengthFt?: number;
  /**
   * The cords in between are too short for this gap (after something was moved): their total
   * length, what the gap needs (with the same slack used to size cords), and, for a single
   * cord, the common length that would reach.
   */
  short?: { have: number; need: number; fix?: number };
}

/** Feet a cord needs to span a gap: 15% slack for going around things, plus a foot. */
export const cordNeed = (gap: number) => gap * 1.15 + 1;

/**
 * A cable from each placed item to the nearest placed item upstream of it. On a light run it
 * attaches at the end female for `end`, otherwise at the nearest point (an inline female).
 */
export function wiringLines(display: Display, view: PhotoView): WiringLine[] {
  const out: WiringLine[] = [];
  for (const n of Object.values(display.nodes)) {
    const mine = n.placements?.[view.id];
    if (!mine) continue;
    // A later part of a run drawn in parts: its plug is on the first part's photo (D89).
    const parts = runParts(n);
    if (parts && parts.includes(view.id) && parts[0] !== view.id) continue;
    let cur = homeLink(display, n.id);
    const seen = new Set([n.id]);
    const via: string[] = [];
    while (cur && cur.kind === 'power' && !seen.has(cur.from)) {
      seen.add(cur.from);
      const parent = display.nodes[cur.from];
      const up = parent?.placements?.[view.id];
      // It plugs in on another photo (a socket on another part, or the parent is only there):
      // no cable here; `crossPhotoLinks` marks where it goes.
      const there = socketView(display, cur.from, cur.id, view.id);
      if (there !== undefined && there !== view.id) break;
      if (up) {
        const to = plugPoint(mine, view);
        let from = plugPoint(up, view);
        const shape = shapePx(up, view, parent.smooth);
        if (shape) {
          const port = socketLabels(display, parent.id).get(cur.id);
          const spot = runSocketSpots(display, parent.id, view)?.find((x) => x.port === port);
          from = spot ? spot.at : port === 'end' && up.kind === 'path' ? shape[shape.length - 1] : nearestOnPolyline(shape, to).at;
        }
        const cord = via.length ? display.nodes[via[0]] : undefined; // the cord this item plugs into
        const color = cableColor(cord?.color) ?? (n.kind === 'load' ? wireColorOf(n) : cableColor(n.color)) ?? CABLE.green;
        const lengthFt = hasScale(view) ? gapFt(from, to, view) : undefined;
        let short: WiringLine['short'];
        const lens = via.map((id) => display.nodes[id]?.lengthFt);
        if (lengthFt !== undefined && via.length && lens.every((x) => x !== undefined)) {
          const have = lens.reduce<number>((a, b) => a + (b ?? 0), 0);
          const need = cordNeed(lengthFt);
          if (need > have + 0.01) short = { have, need: Math.ceil(need), fix: via.length === 1 ? cordFor(lengthFt) : undefined };
        }
        out.push({ childId: n.id, parentId: parent.id, from, to, color, via: [...via].reverse(), lengthFt, short });
        break;
      }
      if (parent?.kind === 'cord') via.push(parent.id);
      cur = homeLink(display, cur.from);
    }
  }
  return out;
}

/**
 * Where something on this photo goes on to another photo (D89), as a small tag to tap:
 * `from`: the item's plug goes to something on another photo; `to`: something on another photo
 * plugs in here; `back` and `on`: a run drawn in parts carries on from or to its next part.
 */
export interface PhotoLink {
  kind: 'from' | 'to' | 'back' | 'on';
  /** The item on this photo the tag is beside. */
  nodeId: string;
  /** The item to show on the other photo. */
  otherId: string;
  /** The other photo, and its name. */
  viewId: string;
  viewName: string;
  /** Photo pixels. */
  at: Pt;
  text: string;
}

export function crossPhotoLinks(display: Display, view: PhotoView): PhotoLink[] {
  const out: PhotoLink[] = [];
  const name = (id: string) => display.views?.find((v) => v.id === id)?.name ?? 'another photo';
  /** The first item upstream that is on a photo, and the link into the step below it. */
  const upstream = (id: string) => {
    let cur = homeLink(display, id);
    const seen = new Set([id]);
    while (cur && cur.kind === 'power' && !seen.has(cur.from)) {
      seen.add(cur.from);
      if (display.nodes[cur.from]?.placements) return cur;
      cur = homeLink(display, cur.from);
    }
    return undefined;
  };
  for (const n of Object.values(display.nodes)) {
    const mine = n.placements?.[view.id];
    const parts = runParts(n);
    // The parts of one strand: where it comes from and where it goes on.
    if (parts && mine?.kind === 'path') {
      const i = parts.indexOf(view.id);
      const shape = shapePx(mine, view, n.smooth)!;
      if (i > 0) out.push({ kind: 'back', nodeId: n.id, otherId: n.id, viewId: parts[i - 1], viewName: name(parts[i - 1]), at: shape[0], text: `${n.id} from ${name(parts[i - 1])}` });
      if (i >= 0 && i < parts.length - 1)
        out.push({ kind: 'on', nodeId: n.id, otherId: n.id, viewId: parts[i + 1], viewName: name(parts[i + 1]), at: shape[shape.length - 1], text: `${n.id} on ${name(parts[i + 1])}` });
    }
    const link = upstream(n.id);
    if (!link) continue;
    const plug = plugView(display, n, view.id);
    // Where it plugs in: the photo of its plug, when what it plugs into is on that one too.
    const at = plug && socketView(display, link.from, link.id, plug);
    if (!at || !plug || at === plug) continue;
    if (plug === view.id && mine) {
      // Its plug is here; what it plugs into is on another photo.
      out.push({ kind: 'from', nodeId: n.id, otherId: link.from, viewId: at, viewName: name(at), at: plugPoint(mine, view), text: `${n.id} into ${link.from} · ${name(at)}` });
    } else if (at === view.id) {
      // It plugs in here, but is drawn on another photo.
      const port = socketLabels(display, link.from).get(link.id);
      const spot = runSocketSpots(display, link.from, view)?.find((s) => s.port === port);
      const parentPl = display.nodes[link.from].placements?.[view.id];
      if (!parentPl) continue;
      out.push({ kind: 'to', nodeId: link.from, otherId: n.id, viewId: plug, viewName: name(plug), at: spot?.at ?? plugPoint(parentPl, view), text: `${n.id} · ${name(plug)}` });
    }
  }
  return out;
}

/** A hanging cable between two points: a quadratic curve that sags a little. */
export function cablePath(a: Pt, b: Pt): string {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const sag = Math.min(d * 0.18, 400);
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2 + sag;
  return `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
}

/** Items not on this photo yet, outlet by outlet, for "Place from plan". */
export function unplaced(display: Display, viewId: string): DisplayNode[] {
  const out: DisplayNode[] = [];
  for (const g of clusterMembers(display)) for (const id of g.members) if (!display.nodes[id].placements?.[viewId]) out.push(display.nodes[id]);
  return out;
}

/** Fit an image inside max×max without enlarging it. */
export function fitWithin(w: number, h: number, max = 2048): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

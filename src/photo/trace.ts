/**
 * Tracing a run on the photo (pure): the points tapped so far, what each tap added, and the open
 * female it started on. Points are fractions of the photo (0..1), as stored.
 *
 * Each tap is one step for "Undo point", however many points it added: a traced stretch along an
 * edge (Follow edges) or a whole suggested edge goes back in one step. Shapes (outline, arch,
 * wrap, mega tree) keep their taps and make the run from them.
 */
import type { Pt } from './geometry';
import { toFrac, toPx } from './geometry';
import { type DrawShape, SHAPE_TAPS, shapePoints } from './shapes';

/** What one step added: `n` points, and `c` corners to count ("3 points"). */
export interface TraceStep {
  n: number;
  c: number;
}

export interface Trace {
  /** The run (or the measuring line) so far. */
  points: Pt[];
  steps: TraceStep[];
  /** Started on this open female: the new run plugs in there. */
  snap?: { parent: string; port: string };
  /** Shapes: the taps so far (the run is made from them). */
  taps: Pt[];
}

export const EMPTY_TRACE: Trace = { points: [], steps: [], taps: [] };

/** One tap, one point. */
const ONE: TraceStep = { n: 1, c: 1 };

type Size = { width: number; height: number };

/** A tapped point. */
export const tapPoint = (t: Trace, p: Pt): Trace => ({ ...t, points: [...t.points, p], steps: [...t.steps, ONE] });

/** The first tap landed on an open female: the run starts there and plugs into it. */
export const startOnFemale = (t: Trace, at: Pt, snap: { parent: string; port: string }): Trace => ({ ...t, points: [at], steps: [ONE], snap });

/**
 * A stretch traced along an edge to the tap. After the first tap (and not from a female) the run
 * may start a little to the side, on the edge: `start` then replaces the first point.
 */
export function traceTo(t: Trace, start: Pt, pts: Pt[]): Trace {
  const points = t.points.length === 1 && !t.snap ? [start, ...pts] : [...t.points, ...pts];
  return { ...t, points, steps: [...t.steps, { n: pts.length, c: 1 }] };
}

/** A whole suggested edge added (each of its points counts as a corner). */
export const addEdge = (t: Trace, pts: Pt[]): Trace => ({ ...t, points: [...t.points, ...pts], steps: [...t.steps, { n: pts.length, c: pts.length }] });

/** "Undo point": take back the last step; taking back the first also lets go of the female. */
export function undoStep(t: Trace): Trace {
  const n = t.steps[t.steps.length - 1]?.n ?? 1;
  return {
    ...t,
    points: t.points.slice(0, Math.max(0, t.points.length - n)),
    steps: t.steps.slice(0, -1),
    snap: t.steps.length <= 1 ? undefined : t.snap,
  };
}

/** Corners so far, as the banner counts them. */
export const corners = (t: Trace) => t.steps.reduce((sum, s) => sum + s.c, 0);

/** A shape being tapped: a mega tree (`fan`: its top and both sides of the base) or an outline, arch or wrap. */
export type ShapeMode = Exclude<DrawShape, 'free'> | 'fan';

/** Taps a shape needs. */
export const tapsFor = (mode: ShapeMode) => (mode === 'fan' ? 3 : SHAPE_TAPS[mode]);

/**
 * The shape's taps so far, and the run they make: the generated outline, arch or wrap once it
 * has its taps (until then, the taps themselves); a mega tree keeps its three points.
 */
export function withShapeTaps(t: Trace, taps: Pt[], mode: ShapeMode, view: Size): Trace {
  const steps = taps.map(() => ONE);
  if (mode === 'fan') return { ...t, taps, steps, points: taps };
  const made = taps.length >= SHAPE_TAPS[mode] ? shapePoints(mode, taps.map((q) => toPx(q, view))) : undefined;
  return { ...t, taps, steps, points: made ? made.map((q) => toFrac(q, view)) : taps };
}

/** One more tap on a shape; a tap after it is complete starts it again. */
export const shapeTap = (t: Trace, p: Pt, mode: ShapeMode, view: Size): Trace =>
  withShapeTaps(t, t.taps.length >= tapsFor(mode) ? [p] : [...t.taps, p], mode, view);

/** Measuring: two taps make the line; a third starts a new one. */
export const measureTap = (t: Trace, p: Pt): Trace => ({ ...t, points: t.points.length >= 2 ? [p] : [...t.points, p] });

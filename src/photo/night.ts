/**
 * How dark the night preview is (pure): 0 is dusk (the sky still blue, the house easy to see,
 * the lights just coming on), 1 is full night (a deep sky, the house in shadow, the lights
 * carrying the picture). A sky-to-ground shade lies over the photo, darker toward the
 * edges; the lights' glow grows as it gets darker.
 */
/** About where the night look was before it could be chosen. */
export const DEFAULT_NIGHT_LEVEL = 0.8;

/** A colour and how much of it lies over the photo (0 to 1). */
type Tint = readonly [r: number, g: number, b: number, a: number];
interface Look {
  /** The shade laid over the photo: at the top (the sky), the middle and the bottom (the ground). */
  top: Tint;
  mid: Tint;
  bottom: Tint;
  /** How much darker the edges are (0 to 1). */
  edge: number;
  /** How strong the lights' glow is (0 to 1). */
  glow: number;
}

// A plain shade (no blend modes or photo filters: those are slow on phones).
const DUSK: Look = { top: [70, 84, 160, 0.38], mid: [58, 58, 100, 0.46], bottom: [30, 30, 46, 0.55], edge: 0.12, glow: 0.65 };
const NIGHT: Look = { top: [10, 18, 52, 0.8], mid: [8, 12, 34, 0.82], bottom: [3, 4, 10, 0.85], edge: 0.4, glow: 1 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const tint = (a: Tint, b: Tint, t: number) =>
  `rgba(${[0, 1, 2].map((i) => Math.round(mix(a[i], b[i], t))).join(', ')}, ${+mix(a[3], b[3], t).toFixed(3)})`;

/** The night look at a level from 0 (dusk) to 1 (night), as CSS colours and numbers. */
export function nightLook(level: number) {
  const t = Math.max(0, Math.min(1, Number.isFinite(level) ? level : DEFAULT_NIGHT_LEVEL));
  return {
    top: tint(DUSK.top, NIGHT.top, t),
    mid: tint(DUSK.mid, NIGHT.mid, t),
    bottom: tint(DUSK.bottom, NIGHT.bottom, t),
    edge: +mix(DUSK.edge, NIGHT.edge, t).toFixed(3),
    glow: +mix(DUSK.glow, NIGHT.glow, t).toFixed(3),
  };
}

/** The look as CSS variables on the photo (the lights' glow). */
export function nightVars(level: number): Record<string, string> {
  return { '--glow': String(nightLook(level).glow) };
}

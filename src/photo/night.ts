/**
 * How dark the night preview is (pure): 0 is dusk (the sky still blue, the house easy to see,
 * the lights just coming on), 1 is full night (a deep sky, the house in shadow, the lights
 * carrying the picture). The photo is multiplied by a sky-to-ground tint and darkened toward the
 * edges; its colour fades; the lights' glow grows as it gets darker.
 */
export const NIGHT_LEVEL_KEY = 'wiring-sketchpad.nightLevel';
/** About where the night look was before it could be chosen. */
export const DEFAULT_NIGHT_LEVEL = 0.8;

type RGB = readonly [number, number, number];
interface Look {
  top: RGB;
  mid: RGB;
  bottom: RGB;
  /** How much darker the edges are (0 to 1). */
  edge: number;
  saturate: number;
  /** How strong the lights' glow is (0 to 1). */
  glow: number;
}

const DUSK: Look = { top: [158, 164, 215], mid: [128, 126, 162], bottom: [98, 94, 106], edge: 0.12, saturate: 0.85, glow: 0.65 };
const NIGHT: Look = { top: [44, 56, 104], mid: [36, 42, 72], bottom: [26, 27, 38], edge: 0.4, saturate: 0.55, glow: 1 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const rgb = (a: RGB, b: RGB, t: number) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(', ')})`;

/** The night look at a level from 0 (dusk) to 1 (night), as CSS colours and numbers. */
export function nightLook(level: number) {
  const t = Math.max(0, Math.min(1, Number.isFinite(level) ? level : DEFAULT_NIGHT_LEVEL));
  return {
    top: rgb(DUSK.top, NIGHT.top, t),
    mid: rgb(DUSK.mid, NIGHT.mid, t),
    bottom: rgb(DUSK.bottom, NIGHT.bottom, t),
    edge: +mix(DUSK.edge, NIGHT.edge, t).toFixed(3),
    saturate: +mix(DUSK.saturate, NIGHT.saturate, t).toFixed(3),
    glow: +mix(DUSK.glow, NIGHT.glow, t).toFixed(3),
  };
}

/** The level chosen on this device. */
export function readNightLevel(): number {
  try {
    const v = Number(localStorage.getItem(NIGHT_LEVEL_KEY));
    return localStorage.getItem(NIGHT_LEVEL_KEY) !== null && v >= 0 && v <= 1 ? v : DEFAULT_NIGHT_LEVEL;
  } catch {
    return DEFAULT_NIGHT_LEVEL;
  }
}

export function saveNightLevel(level: number): void {
  try {
    localStorage.setItem(NIGHT_LEVEL_KEY, String(level));
  } catch {
    // private mode: this visit only
  }
}

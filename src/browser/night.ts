/** The night look in the browser: painting the sky, and the level remembered on this device. */
import { DEFAULT_NIGHT_LEVEL, nightLook } from '../photo/night';

export const NIGHT_LEVEL_KEY = 'wiring-sketchpad.nightLevel';

/**
 * Paints the night shade over a w × h picture: sky to ground, darker toward the edges. The
 * saved picture paints it over the photo; on screen it goes on a small canvas the browser
 * stretches over the photo (a stretched picture is cheap to move about; a big CSS gradient
 * is painted again on every frame of a pan on a phone).
 */
export function paintNightSky(ctx: CanvasRenderingContext2D, w: number, h: number, level: number): void {
  const look = nightLook(level);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, look.top);
  sky.addColorStop(0.45, look.mid);
  sky.addColorStop(1, look.bottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const r = Math.max(w, h) * 0.75;
  const edge = ctx.createRadialGradient(w / 2, h * 0.42, r * 0.5, w / 2, h * 0.42, r);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, `rgba(0,0,0,${look.edge})`);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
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

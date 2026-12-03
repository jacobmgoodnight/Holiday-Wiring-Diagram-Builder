/**
 * How the photo sits in its box (pure): fit, zoom about a point, pinch, pan, and re-fit when the
 * box changes size. `Xf` maps photo pixels to box pixels: box = photo × k + (x, y).
 *
 * Only the view moves: placements are stored as fractions of the photo (`toFrac`), so zooming
 * never changes a measurement.
 */
import type { Pt } from './geometry';

export interface Xf {
  x: number;
  y: number;
  k: number;
}

export interface Size {
  w: number;
  h: number;
}

type Img = { width: number; height: number };

/** The most the photo is magnified (4 box pixels per photo pixel). */
export const MAX_ZOOM = 4;
/** Zoomed out, the photo can shrink to half its fitted size. */
export const MIN_ZOOM_OF_FIT = 0.5;

/** The zoom at which the whole photo fits the box. */
export const fitScale = (box: Size, img: Img) => Math.min(box.w / img.width, box.h / img.height);

/** The whole photo, centred in the box. */
export function fitXf(box: Size, img: Img): Xf {
  const k = fitScale(box, img);
  return { k, x: (box.w - img.width * k) / 2, y: (box.h - img.height * k) / 2 };
}

/** Keep a zoom between half the fitted size and MAX_ZOOM. */
export const clampZoom = (k: number, fitK: number) => Math.min(MAX_ZOOM, Math.max(fitK * MIN_ZOOM_OF_FIT, k));

/** A point in the box (pixels from its top left) as photo pixels. */
export const boxToPhoto = (xf: Xf, p: Pt): Pt => [(p[0] - xf.x) / xf.k, (p[1] - xf.y) / xf.k];

/** Zoom to `k` keeping the photo point under `at` (box pixels) where it is. */
export function zoomAbout(xf: Xf, k: number, at: Pt): Xf {
  return { k, x: at[0] - ((at[0] - xf.x) / xf.k) * k, y: at[1] - ((at[1] - xf.y) / xf.k) * k };
}

/** A mouse wheel turn over `at`: zoom in or out about that point. */
export function wheelXf(xf: Xf, deltaY: number, at: Pt, fitK: number): Xf {
  return zoomAbout(xf, clampZoom(xf.k * Math.exp(-deltaY * 0.0015), fitK), at);
}

/** Where a pinch started: the fingers' distance and midpoint (box pixels), and the view then. */
export interface PinchStart {
  d0: number;
  mid: Pt;
  xf: Xf;
}

/**
 * Two fingers now `d` apart around `mid`: zoom by how far they spread, and keep the photo point
 * that was between them at the start between them now (so a pinch also pans).
 */
export function pinchXf(start: PinchStart, d: number, mid: Pt, fitK: number): Xf {
  const k = clampZoom(start.xf.k * (d / start.d0), fitK);
  const [ix, iy] = boxToPhoto(start.xf, start.mid);
  return { k, x: mid[0] - ix * k, y: mid[1] - iy * k };
}

/** A drag by (dx, dy) box pixels from where it started. */
export const panXf = (start: Xf, dx: number, dy: number): Xf => ({ ...start, x: start.x + dx, y: start.y + dy });

/**
 * The box changed size (a panel opened, the phone turned): a fitted photo is fitted again;
 * otherwise the same spot stays in the middle.
 */
export function resizedXf(cur: Xf, prev: Size, next: Size, img: Img): Xf {
  const fitBefore = fitScale(prev, img);
  if (Math.abs(cur.k - fitBefore) < 1e-3 * fitBefore + 1e-6) return fitXf(next, img);
  return { ...cur, x: cur.x + (next.w - prev.w) / 2, y: cur.y + (next.h - prev.h) / 2 };
}

/** Bulb sizes follow the zoom in steps (×1.2), so pinching does not redraw every frame. */
export const zoomStep = (k: number) => Math.pow(1.2, Math.round(Math.log(k) / Math.log(1.2)));

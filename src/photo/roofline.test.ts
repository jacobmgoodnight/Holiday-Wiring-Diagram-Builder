import { describe, expect, it } from 'vitest';
import { edgeMapFromPixels } from './edges';
import { roofSegments, segmentToAdd } from './roofline';

/**
 * A 320 × 200 picture: blue sky over a grey gable roof (peak at x = 160, y = 40, eaves at
 * y = 100), a wall below with one dark window and a car-like box low down.
 */
function house() {
  const w = 320;
  const h = 200;
  const px = new Uint8ClampedArray(w * h * 4);
  const roofTop = (x: number) => 40 + Math.abs(x - 160) * (60 / 120); // rakes from (40,100) to (160,40) to (280,100)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let c = [110, 160, 230]; // sky
      if (x >= 40 && x <= 280 && y >= roofTop(x) && y < 100) c = [90, 90, 95]; // roof
      if (x >= 50 && x <= 270 && y >= 100 && y < 190) c = [225, 225, 220]; // wall
      if (x >= 120 && x <= 150 && y >= 120 && y < 140) c = [40, 50, 60]; // window
      if (y >= 190) c = [70, 120, 60]; // lawn
      px.set([...c, 255], (y * w + x) * 4);
    }
  return edgeMapFromPixels(px, w, h, 1);
}

describe('suggested roof edges', () => {
  it('finds both rakes of a gable first (sky above), and leaves walls out', () => {
    const segs = roofSegments(house());
    const top = segs.slice(0, 2);
    expect(top.every((s) => s.sky)).toBe(true);
    const near = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 12;
    // One runs from the left eave to the peak, the other from the peak to the right eave.
    expect(top.some((s) => near(s.a, [40, 100]) && near(s.b, [160, 40]))).toBe(true);
    expect(top.some((s) => near(s.a, [160, 40]) && near(s.b, [280, 100]))).toBe(true);
    // No near-vertical segments (wall sides, the window's sides).
    for (const s of segs) expect(Math.abs(s.b[1] - s.a[1]) / Math.max(1, Math.abs(s.b[0] - s.a[0]))).toBeLessThan(2);
  });

  it('adds a tapped edge to the run: both ends, or just the far end when it carries on', () => {
    const seg = { a: [40, 100] as [number, number], b: [160, 40] as [number, number] };
    expect(segmentToAdd(seg, undefined, 8)).toEqual([[40, 100], [160, 40]]);
    expect(segmentToAdd(seg, [42, 98], 8)).toEqual([[160, 40]]); // the run already ends at its start
    expect(segmentToAdd(seg, [170, 30], 8)).toEqual([[160, 40], [40, 100]]); // from the nearer end
  });
});

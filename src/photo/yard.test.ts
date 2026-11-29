import { describe, expect, it } from 'vitest';
import type { PhotoView } from '../model/types';
import { buildDisplay } from '../outline/build';
import { addMeasure, addView, removeMeasure, scaleFrom, setPlacement, yardScaleFrom } from './actions';
import { fppAt, gapFt, lengthFtAlong, runLengthFt, scaleOnFor } from './geometry';
import { takeoff } from '../export/takeoff';

// A 1000 × 1000 photo whose yard follows fpp(y) = 20 / (y − 200): 15 px a foot at row 500
// (by the house), 35 px a foot at row 900 (near the camera).
const base: PhotoView = { id: 'v1', name: 'Front', photoId: 'p', width: 1000, height: 1000 };
const far = { a: [0.4, 0.5] as [number, number], b: [0.475, 0.5] as [number, number], ft: 5, on: 'yard' as const }; // 75 px
const near = { a: [0.4, 0.9] as [number, number], b: [0.575, 0.9] as [number, number], ft: 5, on: 'yard' as const }; // 175 px
const garage = { a: [0.3, 0.45] as [number, number], b: [0.54, 0.45] as [number, number], ft: 16 }; // 240 px on the house

describe('house and yard scales', () => {
  it('fits the yard to two measurements at different depths, and leaves the house scale alone', () => {
    const yard = yardScaleFrom([far, near, garage], base)!;
    expect(yard.k).toBeCloseTo(20, 3);
    expect(yard.h).toBeCloseTo(200, 1);
    expect(yard.ground).toBeCloseTo(470, 3); // a little above the farthest yard measurement
    expect(scaleFrom([far, near, garage], base)).toBeCloseTo(16 / 240, 6); // the garage door only
    const v = { ...base, feetPerPx: 16 / 240, yard };
    expect(fppAt(v, 700, 'yard')).toBeCloseTo(0.04, 6);
    expect(fppAt(v, 700, 'house')).toBeCloseTo(16 / 240, 6);
    // Straight down the lawn from the house to the camera: 20 · ln(700 / 300) ≈ 16.9 ft.
    expect(lengthFtAlong([[500, 500], [500, 900]], v, 'yard')).toBeCloseTo(20 * Math.log(700 / 300), 1);
    // A cord across the lawn uses the yard scale.
    expect(gapFt([400, 900], [575, 900], v)).toBeCloseTo(5, 1);
    // One yard measurement: a constant.
    expect(yardScaleFrom([near], base)).toEqual({ ground: 870, c: 5 / 175 });
  });

  it('measures each item with the house or the yard scale by where it is, unless told', () => {
    const v = { ...base, feetPerPx: 16 / 240, yard: yardScaleFrom([far, near], base)! };
    const roof = { kind: 'path' as const, points: [[0.2, 0.2], [0.8, 0.2]] as [number, number][] };
    const stakes = { kind: 'path' as const, points: [[0.2, 0.85], [0.8, 0.85]] as [number, number][] };
    const bush = { kind: 'area' as const, points: [[0.3, 0.5], [0.4, 0.45], [0.5, 0.52]] as [number, number][] };
    expect(scaleOnFor(v, undefined, roof)).toBe('house');
    expect(scaleOnFor(v, undefined, stakes)).toBe('yard');
    expect(scaleOnFor(v, undefined, bush)).toBe('yard'); // it stands at row 520
    expect(scaleOnFor(v, { scaleOn: 'house' }, stakes)).toBe('house');
    expect(scaleOnFor(base, undefined, stakes)).toBe('house'); // no yard scale: as before
    // 600 px at row 850: 600 × 20 / 650 ≈ 18.5 ft on the yard scale (40 ft on the house's).
    expect(runLengthFt(stakes, v, false, 'yard')).toBeCloseTo((600 * 20) / 650, 1);
    expect(runLengthFt(stakes, v)).toBeCloseTo((600 * 20) / 650, 1); // chosen by where it is
    expect(runLengthFt(roof, v)).toBeCloseTo(600 * (16 / 240), 6);
  });

  it('keeps both scales as measurements come and go, and uses them on the shopping list', () => {
    let d = addView(buildDisplay('O01 Porch\n  L01 Pathway stake lights\n', { id: 'y' }).display, base).display;
    d = addMeasure(d, 'v1', garage).display;
    d = addMeasure(d, 'v1', far).display;
    d = addMeasure(d, 'v1', near).display;
    const v = d.views![0];
    expect(v.feetPerPx).toBeCloseTo(16 / 240, 6);
    expect(v.yard?.k).toBeCloseTo(20, 3);
    d = setPlacement(d, 'L01', 'v1', { kind: 'path', points: [[0.2, 0.85], [0.8, 0.85]] }).display;
    const line = takeoff(d).find((s) => s.title === 'Lights along the house')!.lines[0];
    expect(line.qty).toBe('~18 ft'); // not ~40 ft from the house scale
    // Take the yard measurements back out: the house scale stays, the yard one goes.
    d = removeMeasure(d, 'v1', 2).display;
    d = removeMeasure(d, 'v1', 1).display;
    expect(d.views![0].yard).toBeUndefined();
    expect(d.views![0].feetPerPx).toBeCloseTo(16 / 240, 6);
  });
});

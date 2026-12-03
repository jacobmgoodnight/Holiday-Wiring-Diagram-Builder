/**
 * The pure modules split out of the photo editor (PLAN.md, "Smaller modules"): measuring placed
 * items, the photo's zoom and pan, tracing runs, and finding what a plug plugs into.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBackup } from '../export/backup';
import { lengthOf } from '../export/takeoff';
import { updateNode } from '../model/actions';
import type { Display, PhotoView } from '../model/types';
import { docFromStored } from '../store/doc';
import { addMeasure, addView, setPlacement } from './actions';
import { runConnectors, placedOn, itemPlugFor } from './connectors';
import { type Pt, runSocketSpots, toFrac } from './geometry';
import { freeOutlets, plugTargetAt, portForTap } from './plugTargets';
import { placedMeasure, placedMeasureText, placedRunFt } from './runMeasure';
import { EMPTY_TRACE, addEdge, corners, measureTap, shapeTap, startOnFemale, tapPoint, traceTo, undoStep, withShapeTaps } from './trace';
import { MAX_ZOOM, boxToPhoto, clampZoom, fitXf, panXf, pinchXf, resizedXf, wheelXf, zoomAbout, zoomStep } from './viewport';

const fixtures = new URL('../../fixtures/', import.meta.url);
const saved = parseBackup(readFileSync(new URL('saved-project-2026.backup.json', fixtures), 'utf8')).displays[0];
const golden = JSON.parse(readFileSync(new URL('saved-project-2026.golden.json', fixtures), 'utf8'));
const project = (): Display => docFromStored(saved).result.display;
const front = (d: Display) => d.views!.find((v) => v.id === 'v-front')!;

const close = (a: Pt, b: Pt) => {
  expect(a[0]).toBeCloseTo(b[0], 6);
  expect(a[1]).toBeCloseTo(b[1], 6);
};

describe('measuring placed items (runMeasure)', () => {
  it('gives the recorded feet, bulbs and bush sizes for every item on the saved photos', () => {
    const d = project();
    for (const gv of golden.views) {
      const view = d.views!.find((v) => v.id === gv.id)!;
      for (const g of gv.items) {
        const n = d.nodes[g.id];
        const m = placedMeasure(n, n.placements![view.id], view);
        if (g.kind === 'point') expect(m).toBeUndefined();
        else if (g.kind === 'area') expect(m && m.kind === 'area' && [+m.w.toFixed(6), +m.h.toFixed(6)]).toEqual(g.area);
        else {
          expect(m?.kind).toBe('run');
          if (m?.kind !== 'run') continue;
          expect(m.ft).toBeCloseTo(g.ft, 6);
          // Plain cord has no bulbs; lights have the shopping list's count.
          expect(m.bulbs).toBe(n.kind === 'cord' ? undefined : g.bulbs);
        }
      }
    }
  });

  it('is the same length the shopping list uses', () => {
    const d = project();
    const view = front(d);
    for (const id of ['L01', 'L02', 'L04']) {
      const n = d.nodes[id];
      expect(lengthOf(d, n, view.id)?.ft).toBeCloseTo(placedRunFt(n, n.placements![view.id], view)!, 9);
    }
  });

  it('uses each item’s own scale: ground stakes in the yard, the roofline on the house', () => {
    const d = project();
    const view = front(d);
    const stakes = d.nodes.L04;
    const yard = placedRunFt(stakes, stakes.placements![view.id], view)!;
    const asHouse = placedRunFt({ ...stakes, scaleOn: 'house' }, stakes.placements![view.id], view)!;
    expect(yard).not.toBeCloseTo(asHouse, 1);
    // The smooth curve is shorter than the straight lines through its points.
    const sharp = placedRunFt({ ...stakes, smooth: false }, stakes.placements![view.id], view)!;
    expect(yard).toBeLessThan(sharp);
  });

  it('is undefined for a marker or before the photo is measured', () => {
    const d = project();
    const view = front(d);
    expect(placedMeasure(d.nodes.O01, d.nodes.O01.placements![view.id], view)).toBeUndefined();
    const unmeasured: PhotoView = { ...view, feetPerPx: undefined, yard: undefined, measures: undefined };
    expect(placedMeasure(d.nodes.L01, d.nodes.L01.placements![view.id], unmeasured)).toBeUndefined();
  });

  it('writes the photo tag figures', () => {
    expect(placedMeasureText({ kind: 'run', ft: 48.84, bulbs: 49 })).toBe(' · ~49 ft · 49 bulbs');
    expect(placedMeasureText({ kind: 'run', ft: 39.2 })).toBe(' · ~39 ft');
    expect(placedMeasureText({ kind: 'area', w: 6.93, h: 5.02 })).toBe(' · ~7×5 ft');
    expect(placedMeasureText(undefined)).toBe('');
  });

  it('measures the same on a photo stored at another size', () => {
    // Placements and measurements are fractions of the photo, so a resized photo measures alike.
    const big: PhotoView = { id: 'v', name: 'Front', photoId: 'p', width: 3200, height: 2000 };
    const small: PhotoView = { ...big, width: 800, height: 500 };
    const run = { kind: 'path' as const, points: [[0.1, 0.4], [0.5, 0.2], [0.9, 0.4]] as Pt[] };
    const garage = { a: [0.65, 0.76] as Pt, b: [0.8375, 0.76] as Pt, ft: 16 };
    const lengths = [big, small].map((v) => {
      const d = addMeasure(addView(project(), v).display, v.id, garage).display;
      const view = d.views!.find((x) => x.id === v.id)!;
      return placedRunFt({}, run, view)!;
    });
    expect(lengths[0]).toBeCloseTo(lengths[1], 9);
    expect(lengths[0]).toBeGreaterThan(0);
  });
});

describe('zoom and pan (viewport)', () => {
  const img = { width: 1600, height: 1000 };
  const box = { w: 800, h: 800 };

  it('fits the photo centred in its box', () => {
    expect(fitXf(box, img)).toEqual({ k: 0.5, x: 0, y: 150 });
  });

  it('zooms about the pointer: the photo spot under it stays put', () => {
    const xf = fitXf(box, img);
    const at: Pt = [300, 420];
    close(boxToPhoto(zoomAbout(xf, 1.7, at), at), boxToPhoto(xf, at));
    close(boxToPhoto(wheelXf(xf, -240, at, 0.5), at), boxToPhoto(xf, at));
  });

  it('keeps zoom between half the fitted size and 4×', () => {
    expect(clampZoom(99, 0.5)).toBe(MAX_ZOOM);
    expect(clampZoom(0.01, 0.5)).toBe(0.25);
    expect(wheelXf(fitXf(box, img), 1e6, [0, 0], 0.5).k).toBe(0.25);
  });

  it('pinches: spreading the fingers zooms, and the spot between them follows them', () => {
    const xf = fitXf(box, img);
    const start = { d0: 100, mid: [400, 400] as Pt, xf };
    const next = pinchXf(start, 200, [420, 380], 0.5);
    expect(next.k).toBeCloseTo(1, 9);
    close(boxToPhoto(next, [420, 380]), boxToPhoto(xf, [400, 400]));
  });

  it('pans by the drag', () => {
    expect(panXf({ x: 1, y: 2, k: 3 }, 10, -5)).toEqual({ x: 11, y: -3, k: 3 });
  });

  it('re-fits a fitted photo when the box changes, else keeps the middle', () => {
    const fitted = fitXf(box, img);
    expect(resizedXf(fitted, box, { w: 1000, h: 600 }, img)).toEqual(fitXf({ w: 1000, h: 600 }, img));
    const zoomed = zoomAbout(fitted, 2, [400, 400]);
    const moved = resizedXf(zoomed, box, { w: 1000, h: 600 }, img);
    close(boxToPhoto(moved, [500, 300]), boxToPhoto(zoomed, [400, 400]));
  });

  it('stores the same spot whatever the zoom', () => {
    const view = { width: 1600, height: 1000 };
    const a = fitXf(box, img);
    const b = zoomAbout(a, 3, [123, 456]);
    const spot: Pt = [640, 380]; // photo pixels
    const onScreen = (xf: typeof a): Pt => [spot[0] * xf.k + xf.x, spot[1] * xf.k + xf.y];
    close(toFrac(boxToPhoto(a, onScreen(a)), view), toFrac(boxToPhoto(b, onScreen(b)), view));
  });

  it('steps bulb sizes with the zoom', () => {
    expect(zoomStep(1)).toBe(1);
    expect(zoomStep(1.19)).toBeCloseTo(1.2, 9);
    expect(zoomStep(0.7)).toBeCloseTo(Math.pow(1.2, -2), 9);
  });
});

describe('tracing a run (trace)', () => {
  const view = { width: 1000, height: 500 };

  it('counts taps as points and undoes them one by one', () => {
    let t = tapPoint(tapPoint(EMPTY_TRACE, [0.1, 0.1]), [0.2, 0.1]);
    expect(t.points).toHaveLength(2);
    expect(corners(t)).toBe(2);
    t = undoStep(t);
    expect(t.points).toEqual([[0.1, 0.1]]);
    expect(undoStep(undoStep(t))).toEqual(EMPTY_TRACE);
  });

  it('takes a traced stretch back in one step, and may move the start onto the edge', () => {
    let t = tapPoint(EMPTY_TRACE, [0.1, 0.1]);
    t = traceTo(t, [0.1, 0.12], [[0.15, 0.12], [0.2, 0.12], [0.3, 0.12]]);
    expect(t.points[0]).toEqual([0.1, 0.12]);
    expect(t.points).toHaveLength(4);
    expect(corners(t)).toBe(2);
    t = traceTo(t, [9, 9], [[0.4, 0.12]]);
    expect(t.points).toHaveLength(5); // the start moves only after the first tap
    expect(undoStep(t).points).toHaveLength(4);
    expect(undoStep(undoStep(t)).points).toEqual([[0.1, 0.12]]);
  });

  it('starting on a female plugs in there; undoing that first point lets go of it', () => {
    const snap = { parent: 'L01', port: 'end' };
    let t = startOnFemale(EMPTY_TRACE, [0.5, 0.5], snap);
    t = traceTo(t, [0, 0], [[0.6, 0.5]]);
    expect(t.points).toEqual([[0.5, 0.5], [0.6, 0.5]]); // a run from a female keeps its start
    expect(undoStep(t).snap).toEqual(snap);
    expect(undoStep(undoStep(t)).snap).toBeUndefined();
  });

  it('adds a whole suggested edge, its points counted as corners, and takes it back at once', () => {
    let t = tapPoint(EMPTY_TRACE, [0.1, 0.1]);
    t = addEdge(t, [[0.2, 0.1], [0.5, 0.1]]);
    expect(corners(t)).toBe(3);
    expect(undoStep(t).points).toEqual([[0.1, 0.1]]);
  });

  it('makes shapes from their taps, starting over after a complete one', () => {
    let t = shapeTap(EMPTY_TRACE, [0.2, 0.2], 'outline', view);
    expect(t.points).toEqual([[0.2, 0.2]]);
    t = shapeTap(t, [0.4, 0.6], 'outline', view);
    expect(t.points).toHaveLength(5); // a closed rectangle from two corners
    close(t.points[0], [0.2, 0.2]);
    close(t.points[4], [0.2, 0.2]);
    expect(t.steps).toHaveLength(2);
    expect(shapeTap(t, [0.9, 0.9], 'outline', view).points).toEqual([[0.9, 0.9]]);
    // Undo point on a shape drops its last tap.
    expect(withShapeTaps(t, t.taps.slice(0, -1), 'outline', view).points).toEqual([[0.2, 0.2]]);
    // A mega tree keeps its three taps as they are.
    let m = EMPTY_TRACE;
    for (const p of [[0.5, 0.1], [0.4, 0.9], [0.6, 0.9]] as Pt[]) m = shapeTap(m, p, 'fan', view);
    expect(m.points).toEqual([[0.5, 0.1], [0.4, 0.9], [0.6, 0.9]]);
  });

  it('measures with two taps, a third starting again', () => {
    let t = measureTap(measureTap(EMPTY_TRACE, [0.1, 0.1]), [0.3, 0.1]);
    expect(t.points).toHaveLength(2);
    t = measureTap(t, [0.5, 0.5]);
    expect(t.points).toEqual([[0.5, 0.5]]);
  });
});

describe('what a plug plugs into (plugTargets)', () => {
  it('finds an open female within reach of the finger', () => {
    let d = updateNode(project(), 'L02', { outputs: 3 }).display; // a strand with two inline females and an end
    const view = front(d);
    const end: Pt = [0.85 * 1600, 0.5 * 1000];
    expect(plugTargetAt(d, view, 'L03', [end[0] + 5, end[1]], 1)).toMatchObject({ id: 'L02', port: 'end', name: 'L02 end' });
    // Zoomed in, the same 5 photo px are more screen px: in reach at 4× (20 of 24 px), not at 6×.
    expect(plugTargetAt(d, view, 'L03', [end[0] + 5, end[1]], 4)).toMatchObject({ id: 'L02', port: 'end' });
    expect(plugTargetAt(d, view, 'L03', [end[0] + 5, end[1]], 6)).toBeUndefined();
    // On a zip cord, a drop right on its female uses it; anywhere else along it splices a new one.
    d = project();
    const tap1 = runSocketSpots(d, 'C05', view)!.find((f) => f.port === 'tap1')!.at;
    expect(plugTargetAt(d, view, 'L03', tap1, 1)).toMatchObject({ id: 'C05', port: 'tap1', name: 'C05 tap 1' });
    expect(plugTargetAt(d, view, 'L03', [tap1[0] + 5, tap1[1] + 2], 1)).toMatchObject({ id: 'C05', name: 'C05 (new female)' });
  });

  it('never plugs a strand into itself or something it powers', () => {
    const d = project();
    const view = front(d);
    const tap1: Pt = golden.views[0].females.find((f: { port: string }) => f.port === 'tap1').at;
    expect(plugTargetAt(d, view, 'C05', tap1, 1)?.id).not.toBe('C05');
    // S02 powers L04 and L05: its plug dropped on L05 finds nothing there.
    const l05 = d.nodes.L05.placements!['v-front'] as { x: number; y: number };
    expect(plugTargetAt(d, view, 'S02', [l05.x * view.width, l05.y * view.height], 1)).toBeUndefined();
  });

  it('puts a new female on a zip cord where it is dropped', () => {
    const d = project();
    const view = front(d);
    // Halfway along the cord's second stretch, away from its females.
    const p: Pt = [(0.1 * 1600 + 0.04 * 1600) / 2, (0.8 * 1000 + 0.85 * 1000) / 2];
    expect(plugTargetAt(d, view, 'L03', p, 1)).toMatchObject({ id: 'C05', name: 'C05 (new female)' });
  });

  it('says a full splitter is full, and how many outlets a splitter has free', () => {
    let d = project();
    d = setPlacement(d, 'K01', 'v-front', { kind: 'point', x: 0.9, y: 0.1 }).display;
    const view = front(d);
    expect(freeOutlets(d, d.nodes.K01)).toBe(0);
    expect(plugTargetAt(d, view, 'L03', [0.9 * 1600, 0.1 * 1000], 1)).toMatchObject({ id: 'K01', full: true, name: 'K01' });
    // S02, a 3-way stake, feeds L04, L05 and C02; with a fourth outlet it has one free.
    expect(plugTargetAt(d, view, 'L03', [0.3 * 1600, 0.86 * 1000], 1)).toMatchObject({ id: 'S02', full: true });
    d = updateNode(d, 'S02', { outputs: 4 }).display;
    expect(plugTargetAt(d, view, 'L03', [0.3 * 1600, 0.86 * 1000], 1)).toMatchObject({ id: 'S02', full: false, name: 'S02 · 1 free' });
  });

  it('a tapped run gives its nearest open female; a zip cord takes none (one is spliced in)', () => {
    let d = project();
    expect(portForTap(d, front(d), 'C05', [0, 0])).toBeUndefined();
    d = updateNode(d, 'L02', { outputs: 3 }).display; // a run with two inline females and an end
    const end: Pt = [0.85 * 1600, 0.5 * 1000];
    expect(portForTap(d, front(d), 'L02', end)).toBe('end');
    expect(portForTap(d, front(d), 'L02', [0.66 * 1600, 0.5 * 1000])).toBe('tap1');
  });
});

describe('connectors on the photo (connectors)', () => {
  it('draws bushes under runs under markers, the selected item last in its layer', () => {
    const d = project();
    const order = placedOn(d, 'v-front', 'L01').map((p) => p.node.id);
    expect(order.slice(0, 2).sort()).toEqual(['L14', 'L15']);
    const runs = order.slice(2, 6);
    expect(runs[runs.length - 1]).toBe('L01');
    expect(order.slice(6).every((id) => d.nodes[id].placements!['v-front'].kind === 'point')).toBe(true);
  });

  it('lists every run’s plug and females, one run, or none', () => {
    const d = project();
    const view = front(d);
    const all = runConnectors(d, view, { all: true });
    expect(all.map((r) => r.runId).sort()).toEqual(['C05', 'L01', 'L02', 'L04']);
    expect(all.find((r) => r.runId === 'C05')!.spots.map((s) => s.port)).toEqual(['tap1', 'end']);
    expect(runConnectors(d, view, { only: 'L01' }).map((r) => r.runId)).toEqual(['L01']);
    expect(runConnectors(d, view, {})).toEqual([]);
  });

  it('joins a strand plugged into the female it starts on (end to end)', () => {
    let d = project();
    const view = front(d);
    // A run starting right at the zip cord's open end-of-line female, plugged into it.
    const end = golden.views[0].females.find((f: { port: string }) => f.port === 'end').at as Pt;
    d = setPlacement(d, 'L14', 'v-front', { kind: 'path', points: [toFrac(end, view), [0.02, 0.6]] }).display;
    d = { ...d, nodes: { ...d.nodes, L14: { ...d.nodes.L14, category: 'mini' } } };
    const joined = runConnectors(d, view, { all: true }).find((r) => r.runId === 'L14');
    expect(joined?.joined).toBe(true);
    expect(runConnectors(d, view, { all: true }).find((r) => r.runId === 'L01')?.joined).toBeUndefined();
  });

  it('gives placed items a plug, amber until plugged in', () => {
    let d = project();
    const view = front(d);
    const snowman = placedOn(d, 'v-front').find((p) => p.node.id === 'L05')!;
    expect(itemPlugFor(d, view, snowman, 10)).toMatchObject({ id: 'L05', loose: false, at: [0.55 * 1600 + 9.5, 0.85 * 1000 + 9.5] });
    d = setPlacement(d, 'O01', 'v-front', { kind: 'point', x: 0.36, y: 0.7 }).display;
    expect(itemPlugFor(d, view, placedOn(d, 'v-front').find((p) => p.node.id === 'O01')!, 10)).toBeUndefined(); // an outlet is the wall
  });
});

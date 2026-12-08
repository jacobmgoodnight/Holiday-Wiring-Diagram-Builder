/** One strand drawn in parts across photos, going on round the house (D89). */
import { describe, expect, it } from 'vitest';
import { updateNode } from '../model/actions';
import { socketLabels } from '../model/graph';
import type { Display, PhotoView } from '../model/types';
import { buildDisplay } from '../outline/build';
import { syncFromModel } from '../outline/sync';
import { bulbTally, lengthOf } from '../export/takeoff';
import { addView, removeView, setPlacement, setRunParts, spliceFemale, swapEnds } from './actions';
import {
  bulbCount,
  crossPhotoLinks,
  partBefore,
  partNames,
  partsLengthFt,
  partWithSocket,
  runParts,
  runSocketSpots,
  wiringLines,
} from './geometry';

// Two photos of the same house: 2000 px wide, 1 px = 0.02 ft on the front and 0.01 ft on the side.
const front: PhotoView = { id: 'v1', name: 'Front', photoId: 'p1', width: 2000, height: 1000, feetPerPx: 0.02 };
const left: PhotoView = { id: 'v2', name: 'Left side', photoId: 'p2', width: 2000, height: 1000, feetPerPx: 0.01 };
const back: PhotoView = { id: 'v3', name: 'Back', photoId: 'p3', width: 2000, height: 1000 };

const text = 'O01 Porch outlet\n  L01 C9 roofline\n  C01 SPT-1 zip cord\n    Wreath\n';

/** L01 (C9) and C01 (zip cord, the wreath L02 on tap1, a tap2 and an end female) on both photos. */
function twoPhotos(): Display {
  let d = buildDisplay(text, { id: 'x' }).display;
  for (const v of [front, left, back]) d = addView(d, v).display;
  d = updateNode(d, 'C01', { outputs: 3 }).display;
  for (const id of ['L01', 'C01']) {
    d = setPlacement(d, id, 'v1', { kind: 'path', points: [[0.1, 0.2], [0.5, 0.2]] }).display; // 800 px: 16 ft
    d = setPlacement(d, id, 'v2', { kind: 'path', points: [[0.2, 0.5], [0.6, 0.5]] }).display; // 800 px: 8 ft
  }
  return d;
}
const joined = () => setRunParts(setRunParts(twoPhotos(), 'L01', ['v1', 'v2']).display, 'C01', ['v1', 'v2']).display;

describe('one strand drawn in parts on several photos', () => {
  it('is the same lights again on each photo until joined', () => {
    const d = twoPhotos();
    expect(runParts(d.nodes.L01)).toBeUndefined();
    expect(lengthOf(d, d.nodes.L01)).toEqual({ ft: 16, approx: true });
    expect(lengthOf(d, d.nodes.L01, 'v2')).toEqual({ ft: 8, approx: true });
    // Drawn on another photo already: it may carry on from there.
    expect(partBefore(d, d.nodes.L01, 'v2')?.id).toBe('v1');
  });

  it('adds up the lengths of its parts', () => {
    const d = joined();
    expect(runParts(d.nodes.L01)).toEqual(['v1', 'v2']);
    expect(partNames(d, d.nodes.L01)).toBe('Front → Left side');
    expect(partsLengthFt(d, d.nodes.L01)).toEqual({ ft: 24, each: [{ viewId: 'v1', ft: 16 }, { viewId: 'v2', ft: 8 }] });
    expect(lengthOf(d, d.nodes.L01)).toEqual({ ft: 24, approx: true });
    expect(lengthOf(d, d.nodes.L01, 'v2')).toEqual({ ft: 24, approx: true });
    // One photo's bulbs are its own part's; the whole plan's are the whole strand's.
    const c9 = (ft: number) => bulbCount(ft, 12);
    expect(bulbTally(d, 'v1').bulbs).toBe(c9(16));
    expect(bulbTally(d, 'v2').bulbs).toBe(c9(8));
    expect(bulbTally(d).bulbs).toBe(c9(24));
    // A typed length still wins.
    const typed = updateNode(d, 'L01', { lengthFt: 30 }).display;
    expect(lengthOf(typed, typed.nodes.L01)).toEqual({ ft: 30, approx: false });
    expect(bulbTally(typed, 'v2').bulbs).toBe(c9(30));
  });

  it('has no length while a part is on a photo with no scale', () => {
    let d = setPlacement(joined(), 'L01', 'v3', { kind: 'path', points: [[0.1, 0.1], [0.9, 0.1]] }).display;
    d = setRunParts(d, 'L01', ['v1', 'v2', 'v3']).display;
    expect(partsLengthFt(d, d.nodes.L01)?.ft).toBeUndefined();
    expect(lengthOf(d, d.nodes.L01)).toBeUndefined();
    expect(partBefore(d, d.nodes.L01, 'v3')).toBeUndefined(); // already a part
  });

  it('carries on from the last part when drawn on another photo', () => {
    const d = setPlacement(joined(), 'L01', 'v3', { kind: 'path', points: [[0.1, 0.1], [0.9, 0.1]] }).display;
    expect(partBefore(d, d.nodes.L01, 'v3')?.id).toBe('v2');
    expect(partBefore(d, d.nodes.L01, 'v2')).toBeUndefined();
  });

  it('needs a run drawn on two photos to join', () => {
    expect(() => setRunParts(twoPhotos(), 'L01', ['v1'])).toThrow(/two photos/);
    expect(() => setRunParts(twoPhotos(), 'L01', ['v1', 'v3'])).toThrow(/as a run on each photo/);
    expect(() => setRunParts(twoPhotos(), 'L01', ['v1', 'v1'])).toThrow(/two photos/);
  });

  it('has its plug on the first part, its end female on the last and females numbered along', () => {
    const d = joined();
    expect(d.nodes.C01.placements?.v1).toMatchObject({ taps: [1 / 3, 2 / 3] });
    expect(d.nodes.C01.placements?.v2).toMatchObject({ taps: [] });
    expect(runSocketSpots(d, 'C01', front)!.map((s) => [s.port, s.childId])).toEqual([
      ['tap1', 'L02'],
      ['tap2', undefined],
    ]);
    expect(runSocketSpots(d, 'C01', left)!.map((s) => s.port)).toEqual(['end']);
    expect(partWithSocket(d.nodes.C01, 'tap2')).toBe('v1');
    expect(partWithSocket(d.nodes.C01, 'end')).toBe('v2');
  });

  it('adds a female on a later part, numbered after the ones before', () => {
    let r = spliceFemale(joined(), 'C01', 'v2', 0.5);
    expect(r.port).toBe('tap3');
    let d = r.display;
    expect(d.nodes.C01.outputs).toBe(4);
    expect(d.nodes.C01.placements?.v1).toMatchObject({ taps: [1 / 3, 2 / 3] });
    expect(d.nodes.C01.placements?.v2).toMatchObject({ taps: [0.5] });
    expect(runSocketSpots(d, 'C01', left)!.map((s) => s.port)).toEqual(['tap3', 'end']);
    // One added before the wreath's on the first part: the wreath moves along to tap2.
    r = spliceFemale(d, 'C01', 'v1', 0.1);
    d = r.display;
    expect(r.port).toBe('tap1');
    const wreath = d.links.find((l) => l.to === 'L02')!;
    expect(socketLabels(d, 'C01').get(wreath.id)).toBe('tap2');
    expect(runSocketSpots(d, 'C01', left)!.map((s) => s.port)).toEqual(['tap4', 'end']);
    // On a photo that is not one of its parts, it says where to add them.
    const third = setPlacement(d, 'C01', 'v3', { kind: 'path', points: [[0.1, 0.1], [0.9, 0.1]] }).display;
    expect(() => spliceFemale(third, 'C01', 'v3', 0.5)).toThrow(/drawn in parts on other photos/);
  });

  it('swaps ends across all its parts', () => {
    const d0 = spliceFemale(joined(), 'C01', 'v2', 0.25).display; // tap3 on the side
    const d = swapEnds(d0, 'C01', 'v1').display;
    expect(d.nodes.C01.parts).toEqual(['v2', 'v1']);
    expect(d.nodes.C01.placements?.v2).toMatchObject({ points: [[0.6, 0.5], [0.2, 0.5]], taps: [0.75] });
    const v1 = d.nodes.C01.placements?.v1;
    expect(v1?.kind === 'path' && v1.points).toEqual([[0.5, 0.2], [0.1, 0.2]]);
    expect(v1?.kind === 'path' && v1.taps?.map((t) => +t.toFixed(4))).toEqual([0.3333, 0.6667]);
    // The wreath was on tap1 (first along); it is now the last of three.
    const wreath = d.links.find((l) => l.to === 'L02')!;
    expect(socketLabels(d, 'C01').get(wreath.id)).toBe('tap3');
    expect(runSocketSpots(d, 'C01', front)!.map((s) => s.port)).toEqual(['tap2', 'tap3', 'end']);
  });

  it('draws cables only on the photo where things plug in, with tags to the other photo', () => {
    let d = joined();
    d = setPlacement(d, 'O01', 'v1', { kind: 'point', x: 0.05, y: 0.2 }).display;
    d = setPlacement(d, 'O01', 'v2', { kind: 'point', x: 0.1, y: 0.5 }).display;
    d = setPlacement(d, 'L02', 'v2', { kind: 'point', x: 0.4, y: 0.8 }).display; // the wreath, round the side
    // The zip cord's plug and its first female are on the front.
    expect(wiringLines(d, front).map((w) => [w.childId, w.parentId])).toEqual([
      ['L01', 'O01'],
      ['C01', 'O01'],
    ]);
    // On the side: no cable from the outlet to a later part, and none for the wreath, whose female is on the front.
    expect(wiringLines(d, left)).toEqual([]);
    const tags = (v: PhotoView) => crossPhotoLinks(d, v).map((t) => [t.kind, t.nodeId, t.otherId, t.viewId, t.text]);
    expect(tags(front)).toEqual([
      ['on', 'L01', 'L01', 'v2', 'L01 on Left side'],
      ['on', 'C01', 'C01', 'v2', 'C01 on Left side'],
      ['to', 'C01', 'L02', 'v2', 'L02 · Left side'],
    ]);
    expect(tags(left)).toEqual([
      ['back', 'L01', 'L01', 'v1', 'L01 from Front'],
      ['back', 'C01', 'C01', 'v1', 'C01 from Front'],
      ['from', 'L02', 'C01', 'v1', 'L02 into C01 · Front'],
    ]);
    // The tag sits at the female it plugs into.
    const to = crossPhotoLinks(d, front).find((t) => t.kind === 'to')!;
    expect(to.at[0]).toBeCloseTo(200 + 800 / 3, 0);
  });

  it('tags only what plugs in on another photo, not what is drawn on both', () => {
    let d = twoPhotos();
    d = setPlacement(d, 'O01', 'v1', { kind: 'point', x: 0.05, y: 0.2 }).display;
    d = setPlacement(d, 'O01', 'v2', { kind: 'point', x: 0.1, y: 0.5 }).display;
    d = setPlacement(d, 'L02', 'v1', { kind: 'point', x: 0.4, y: 0.8 }).display;
    expect(crossPhotoLinks(d, front)).toEqual([]);
    expect(crossPhotoLinks(d, left)).toEqual([]);
    expect(wiringLines(d, left).map((w) => w.childId)).toEqual(['L01', 'C01']);
    // The outlet only on the front, the zip cord only on the side.
    d = setPlacement(d, 'O01', 'v2', null).display;
    d = setPlacement(d, 'C01', 'v1', null).display;
    expect(crossPhotoLinks(d, left).map((t) => [t.kind, t.nodeId, t.otherId, t.viewId])).toEqual([
      ['from', 'L01', 'O01', 'v1'],
      ['from', 'C01', 'O01', 'v1'],
      ['to', 'C01', 'L02', 'v1'],
    ]);
    expect(crossPhotoLinks(d, front).map((t) => [t.kind, t.nodeId, t.otherId, t.viewId])).toEqual([
      ['to', 'O01', 'C01', 'v2'],
      ['from', 'L02', 'C01', 'v2'],
    ]);
    // The wreath on the front plugs into the zip cord on the side: no cable to the outlet instead.
    expect(wiringLines(d, front).map((w) => w.childId)).toEqual(['L01']);
  });

  it('stops being in parts when a part is taken off or its photo removed', () => {
    const d = joined();
    expect(setPlacement(d, 'L01', 'v2', null).display.nodes.L01.parts).toBeUndefined();
    expect(setPlacement(d, 'L01', 'v2', { kind: 'point', x: 0.5, y: 0.5 }).display.nodes.L01.parts).toBeUndefined();
    expect(removeView(d, 'v2').display.nodes.C01.parts).toBeUndefined();
    // Three parts, one removed: still two.
    let three = setPlacement(d, 'L01', 'v3', { kind: 'path', points: [[0.1, 0.1], [0.9, 0.1]] }).display;
    three = setRunParts(three, 'L01', ['v1', 'v2', 'v3']).display;
    expect(removeView(three, 'v2').display.nodes.L01.parts).toEqual(['v1', 'v3']);
  });

  it('goes back to the same lights again on each photo', () => {
    const d0 = spliceFemale(joined(), 'C01', 'v2', 0.5).display;
    const d = setRunParts(d0, 'C01', null).display;
    expect(d.nodes.C01.parts).toBeUndefined();
    expect(d.nodes.C01.placements?.v1).toMatchObject({ taps: [1 / 3, 2 / 3] });
    expect(d.nodes.C01.placements?.v2).not.toHaveProperty('taps');
    expect(runSocketSpots(d, 'C01', left)!.map((s) => s.port)).toEqual(['tap1', 'tap2', 'tap3', 'end']);
    expect(lengthOf(d, d.nodes.L01)).toEqual({ ft: 24, approx: true }); // L01 is still joined
  });

  it('keeps its parts through text edits', () => {
    const synced = syncFromModel(joined());
    const edited = buildDisplay(synced.text.replace('C9 roofline', 'C9 roofline round the side'), {
      previous: { display: synced.result.display, text: synced.text, lineNodeIds: synced.result.lineNodeIds },
    }).display;
    expect(edited.nodes.L01).toMatchObject({ label: 'C9 roofline round the side', parts: ['v1', 'v2'] });
  });
});

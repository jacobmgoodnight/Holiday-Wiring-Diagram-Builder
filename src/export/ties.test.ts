import { describe, expect, it } from 'vitest';
import { updateNode } from '../model/actions';
import type { Display, Marks } from '../model/types';
import { buildDisplay } from '../outline/build';
import { addView, setPlacement } from '../photo/actions';
import { takedownSteps } from './installSteps';
import { assignTieColors, labelPrep, labelsFor, setMarks, wrapText } from './labels';
import { changedMarks, tieReview, autoTieColor, placeOf, tiesFor, tiesText, tieSupplies } from './ties';

it('counts both cord ends and each story on each copy once', () => {
  const display = buildDisplay('O01 Porch\n  C01 Green cord 20ft x2\n    L01 C9 stringer x3\n  L02 Wreath [retired]\n', {id:'supply'}).display;
  display.nodes.L01.story = 2;
  const d = setMarks(display, {colors:true,stories:true});
  expect(tieSupplies(d,['O01','C01','L01','L01','L02']).colors).toMatchObject([{color:'red',count:10}]);
});

it('separates matching marks, missing colors and stored changes', () => {
  const d = plan({colors:true,stories:true});
  d.nodes.L01.storage = 'T-001';
  d.nodes.L04.story = 2;
  d.nodes.L05.retired = true;
  const changed = structuredClone(d);
  changed.nodes.O01.tieColor = 'blue';
  expect(changedMarks(d,changed)).toEqual(['L01 · 1 red tie → 1 blue tie']);
  expect(tieReview(d,['C01','L01','L04','L05']).shared).toEqual([['C01','L01']]);
  delete changed.nodes.O01.tieColor;
  expect(tieReview(changed,['L01','L01','L05']).missing).toEqual(['L01']);
});

const text = `# Yard
O01 Garage outlet
  C01 green cord 25ft
    L01 C9 roofline run
    L02 Walkway stakes
  S01 3-way yard stake
    L03 Front hedge
O02 Porch outlet
  L04 Lit tree
  L05 Wreath
`;

function plan(marks?: Marks): Display {
  let d = buildDisplay(text, { id: 't' }).display;
  d = updateNode(d, 'L02', { category: 'pathway' }).display;
  d = updateNode(d, 'S01', { subtype: 'stake' }).display;
  d = updateNode(d, 'L04', { category: 'tree' }).display;
  d = updateNode(d, 'L03', { category: 'mini' }).display;
  return marks ? setMarks(d, marks) : d;
}
const colors = (d: Display) => Object.fromEntries(['C01', 'L01', 'L02', 'S01', 'L03', 'L04', 'L05'].map((id) => [id, tiesFor(d, id)?.color]));

describe('zip-tie colours by place (D79)', () => {
  it('knows ground stakes and trees and bushes', () => {
    const d = plan();
    expect(Object.fromEntries(Object.keys(d.nodes).map((id) => [id, placeOf(d.nodes[id])]))).toEqual({
      O01: undefined,
      C01: undefined,
      L01: undefined,
      L02: 'ground',
      S01: 'ground',
      L03: 'greenery',
      O02: undefined,
      L04: 'greenery',
      L05: undefined,
    });
    // A bush drawn as an area on a photo counts, whatever it is called.
    let e = addView(d, { id: 'v', name: 'Front', photoId: 'p', width: 100, height: 100 }).display;
    e = setPlacement(e, 'L05', 'v', { kind: 'area', points: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2]] }).display;
    expect(placeOf(e.nodes.L05)).toBe('greenery');
  });

  it('turning colours on gives ground stakes brown and trees and bushes green; outlets get the others', () => {
    const d = plan({ colors: true });
    expect(d.marks).toEqual({ colors: true, ground: 'brown', greenery: 'green' });
    expect([d.nodes.O01.tieColor, d.nodes.O02.tieColor]).toEqual(['red', 'blue']);
    expect(colors(d)).toEqual({ C01: 'red', L01: 'red', L02: 'brown', S01: 'brown', L03: 'green', L04: 'green', L05: 'blue' });
    expect(autoTieColor(d, 'L02')).toEqual({ color: 'brown', from: 'ground' });
    expect(autoTieColor(d, 'L01')).toEqual({ color: 'red', from: 'outlet' });
    // The label sheet counts them.
    expect(labelPrep(labelsFor(d)).ties).toEqual([
      { color: 'red', count: 3 },
      { color: 'blue', count: 1 },
      { color: 'green', count: 2 },
      { color: 'brown', count: 2 },
    ]);
  });

  it('a rule can be changed or turned off, and stays off when colours are turned off and on again', () => {
    let d = plan({ colors: true });
    d = setMarks(d, { ...d.marks, ground: 'black', greenery: false });
    expect(colors(d)).toMatchObject({ L02: 'black', S01: 'black', L03: 'red', L04: 'blue' });
    d = setMarks(d, { ...d.marks, colors: false });
    d = setMarks(d, { ...d.marks, colors: true });
    expect(d.marks).toMatchObject({ ground: 'black', greenery: false });
  });

  it('an item can have its own colour, over its place and its outlet', () => {
    let d = plan({ colors: true, stories: true });
    d = updateNode(d, 'L04', { tieColor: 'white', story: 2 }).display;
    d = updateNode(d, 'L01', { tieColor: 'yellow' }).display;
    expect(tiesFor(d, 'L04')).toEqual({ color: 'white', count: 2 });
    expect(tiesFor(d, 'L01')).toEqual({ color: 'yellow', count: 1 });
    // What it would get without its own: still shown as Auto.
    expect(autoTieColor(d, 'L04')).toEqual({ color: 'green', from: 'greenery' });
  });

  it('take-down steps use the place colour', () => {
    const steps = takedownSteps(plan({ colors: true, stories: true })).map((s) => s.text);
    expect(steps).toEqual([
      'Unplug Wreath (L05) from Porch outlet (O02). Add 1 blue tie at the plug.',
      'Unplug Lit tree (L04) from Porch outlet (O02). Add 1 green tie at the plug.',
      'Unplug Front hedge (L03) from socket 1 of 3-way yard stake (S01). Add 1 green tie at the plug.',
      'Unplug 3-way yard stake (S01) from Garage outlet (O01). Add 1 brown tie at the plug.',
      'Unplug Walkway stakes (L02) from socket 2 of green cord (C01). Add 1 brown tie at the plug.',
      'Unplug C9 roofline run (L01) from socket 1 of green cord (C01). Add 1 red tie at the plug.',
      'Unplug green cord 25 ft (C01) from Garage outlet (O01). Add 1 red tie at each end.',
    ]);
  });

  it('stories only: no colours anywhere, place rules or not', () => {
    const d = plan({ stories: true });
    expect(d.marks).toEqual({ stories: true });
    expect(tiesText(tiesFor(d, 'L02'))).toBe('1 tie');
  });

  it('a big house: more outlets than colours, so colours come round again, never brown or green', () => {
    const many = `# Big\n${Array.from({ length: 12 }, (_, i) => `O${String(i + 1).padStart(2, '0')} Outlet ${i + 1}\n  Lights ${i + 1}`).join('\n')}\n`;
    const d = { ...buildDisplay(many, { id: 'b' }).display, marks: { colors: true, ground: 'brown', greenery: 'green' } as Marks };
    expect(Object.values(assignTieColors(d))).toEqual(['red', 'blue', 'yellow', 'orange', 'purple', 'white', 'black', 'pink', 'gray', 'red', 'blue', 'yellow']);
    // With the rules off, all eleven first.
    const off = { ...d, marks: { colors: true, ground: false, greenery: false } as Marks };
    expect(Object.values(assignTieColors(off))).toEqual(['red', 'blue', 'yellow', 'orange', 'purple', 'white', 'black', 'green', 'pink', 'gray', 'brown', 'red']);
  });
});

describe('labels that stay on the plug (D80)', () => {
  it('can say which outlet, so two outlets sharing a colour are told apart', () => {
    const d = plan({ colors: true });
    expect(labelsFor(d, { outlet: true, ids: new Set(['L01', 'L04', 'C01']) }).map((l) => [l.key, l.outlet, l.text])).toEqual([
      ['C01:plug', 'on O01', '25 ft · C01 · on O01'],
      ['C01:far', 'on O01', '25 ft · C01 · on O01'],
      ['L01', 'on O01', 'C9 roofline run · L01 · on O01'],
      ['L04', 'on O02', 'Lit tree · L04 · on O02'],
    ]);
    // Off by default: the labels read as before.
    expect(labelsFor(d, { ids: new Set(['L01']) })[0]).toMatchObject({ outlet: undefined, text: 'C9 roofline run · L01' });
  });

  it('wrap labels repeat the text so it reads from any side', () => {
    expect(wrapText('L02 Garage peak · on O03')).toBe('L02 Garage peak · on O03   L02 Garage peak · on O03   L02 Garage peak · on O03');
  });
});


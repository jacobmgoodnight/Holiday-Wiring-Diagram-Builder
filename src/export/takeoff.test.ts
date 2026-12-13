import { describe, expect, it } from 'vitest';
import { updateNode } from '../model/actions';
import type { PhotoView } from '../model/types';
import { buildDisplay } from '../outline/build';
import { addView, setPlacement } from '../photo/actions';
import { photoItems, photoNote, takeoff, takeoffRows, takeoffText } from './takeoff';

const text = `# Test
O01 Porch outlet
  C01 green cord 25ft
    L01 C9 roofline run warm white 40ft
      L02 C9 roofline run warm white
  C02 SPT-1 zip cord 30ft
    Wreath
    Wreath
  S01 3-way splitter
    Inflatable x2
L05 Multicolor C9 porch run 10ft
L06 Net lights
`;
const view: PhotoView = { id: 'v1', name: 'Front', photoId: 'p', width: 2000, height: 1000, feetPerPx: 0.05 };

function plan() {
  let d = addView(buildDisplay(text, { id: 't' }).display, view).display;
  d = updateNode(d, 'C02', { outputs: 3 }).display;
  d = setPlacement(d, 'L02', 'v1', { kind: 'path', points: [[0.1, 0.2], [0.3, 0.2]] }).display; // 400 px = 20 ft
  d = setPlacement(d, 'L06', 'v1', { kind: 'area', points: [[0.1, 0.6], [0.2, 0.6], [0.2, 0.7], [0.1, 0.7]] }).display;
  return d;
}

describe('shopping list', () => {
  it('adds up lights by type, colour and spacing, using photo lengths where the plan has none', () => {
    const s = takeoff(plan());
    const lights = s.find((x) => x.title === 'Lights along the house')!;
    expect(lights.lines[0]).toEqual({
      item: 'C9/C7 light strings · Warm white · white wire · 12″ apart', // the wire as drawn: the name's colour unless chosen
      qty: '~60 ft',
      detail: '≈ 3 strings of 25 bulbs (62 bulbs) · buy ~66 ft with 10% for corners',
      ids: ['L01', 'L02'],
      buy: { n: 3, unit: 'string' }, // priced per string
      key: 'lights along the house|c9/c7 light strings · warm white · 12″ apart',
    });
    expect(lights.lines[1].item).toBe('C9/C7 light strings · Multicolor · green wire · 12″ apart');
  });

  it('a C9 stringer is wire with sockets: bulbs by colour, a spool, plugs and females', () => {
    let d = buildDisplay('O01 Porch\n  L01 Multicolor C9 stringer 40ft\n  L02 Multicolor C9 stringer 20ft\n', { id: 's' }).display;
    d = updateNode(d, 'L01', { outputs: 2 }).display; // one inline female + the end
    d = updateNode(d, 'L02', { outputs: 1 }).display;
    const line = takeoff(d)[0].lines[0];
    expect(line.item).toBe('C9 stringer · Multicolor · green wire · sockets 12″ apart');
    expect(line.qty).toBe('60 ft');
    expect(line.detail).toBe('62 bulbs to buy: 14 red, 12 green, 12 blue, 12 orange, 12 yellow · wire ~66 ft with 10% for corners (a 100 ft spool) · 2 male plugs + 3 females');
  });

  it('buys white zip cord apart from green', () => {
    const d = buildDisplay('O01 Porch\n  C01 SPT-1 zip cord 30ft\n  C02 White SPT-1 zip cord 20ft\n  C03 white zip cord 15ft\n', { id: 'z' }).display;
    const lines = takeoff(d).find((x) => x.title === 'Zip cord and multi-outlet cords')!.lines;
    expect(lines.map((l) => [l.item, l.qty])).toEqual([
      ['SPT-1 zip cord', '30 ft'],
      ['SPT-1 zip cord (white)', '35 ft'],
    ]);
  });

  it('lists bushes, zip cord females, cords by length, gear and props', () => {
    const s = Object.fromEntries(takeoff(plan()).map((x) => [x.title, x.lines]));
    expect(s['Bushes and trees']).toEqual([expect.objectContaining({ item: 'Net lights · Warm white · green wire', qty: '~10×5 ft', detail: '≈ 3 4×6 ft nets', ids: ['L06'], buy: { n: 3, unit: 'net' } })]);
    expect(s['Zip cord and multi-outlet cords']).toEqual([expect.objectContaining({ item: 'SPT-1 zip cord', qty: '30 ft', detail: '2 inline females + 1 end female', ids: ['C02'], buy: { n: 30, unit: 'ft' } })]);
    expect(s['Extension cords']).toEqual([expect.objectContaining({ item: '25 ft green extension cord', qty: '× 1', ids: ['C01'], buy: { n: 1, unit: 'cord' } })]);
    expect(s['Splitters, timers and controllers']).toEqual([expect.objectContaining({ item: '3-way splitter', qty: '× 1', ids: ['S01'] })]);
    expect(s['Props and other lights'].map((l) => [l.item, l.qty])).toEqual([
      ['Wreath', '× 2'],
      ['Inflatable', '× 2'],
    ]);
  });

  it('says which runs have no length, and can list only what is new this year', () => {
    const d = updateNode(plan(), 'L02', { placements: undefined }).display;
    const line = takeoff(d)[0].lines[0];
    expect(line.qty).toBe('40 ft');
    expect(line.detail).toContain('1 run without a length (L02)');
    const fresh = takeoff(updateNode(d, 'C01', { isNew: true }).display, { onlyNew: true });
    expect(fresh.map((x) => x.title)).toEqual(['Extension cords']);
  });

  it('copies as text and CSV rows', () => {
    const s = takeoff(plan());
    expect(takeoffText('Test', s)).toContain('Lights along the house\n- C9/C7 light strings · Warm white · white wire · 12″ apart: ~60 ft (≈ 3 strings of 25 bulbs (62 bulbs) · buy ~66 ft with 10% for corners) [L01, L02]\n');
    expect(takeoffRows(s)[0]).toEqual(['section', 'item', 'quantity', 'detail', 'ids']);
    expect(takeoffRows(s)).toContainEqual(['Extension cords', '25 ft green extension cord', '× 1', '', 'C01']);
  });
});

describe('strands and wire (D86)', () => {
  const minis = '# Minis\nO01 Porch\n  L01 Porch rail minis 30ft\n  L02 Porch rail minis 20ft\n  L03 Front bush\n';

  it('buys runs by the strand when every one has its strands counted, with a key of its own', () => {
    let d = buildDisplay(minis, { id: 'm' }).display;
    d = updateNode(d, 'L01', { strands: 2 }).display;
    let line = takeoff(d)[0].lines[0];
    expect(line.qty).toBe('50 ft'); // one of two counted: still by the foot, with a note
    expect(line.detail).toContain('2 strands counted on L01');
    expect(line.key).toBe('lights along the house|mini light strings · warm white · 4″ apart'); // the key from before D86
    d = updateNode(d, 'L02', { strands: 1, qty: 2 }).display;
    line = takeoff(d)[0].lines[0];
    expect(line).toMatchObject({ item: 'Mini light strings · Warm white · green wire · 4″ apart', qty: '4 strands', detail: '70 ft of lights', buy: { n: 4, unit: 'strand' } });
    expect(line.key).toBe('lights along the house|mini light strings · warm white · 4″ apart · by the strand'); // a price per foot isn't taken per strand
  });

  it('buys a bush by its strands when counted, and a mega tree by its own count', () => {
    let d = addView(buildDisplay('O01 Porch\n  L03 Front bush minis multicolor\n  L04 Mega tree\n', { id: 'b' }).display, view).display;
    d = setPlacement(d, 'L03', 'v1', { kind: 'area', points: [[0.1, 0.6], [0.2, 0.6], [0.2, 0.7], [0.1, 0.7]] }).display; // 10×5 ft
    d = setPlacement(d, 'L04', 'v1', { kind: 'area', points: [[0.5, 0.1], [0.3, 0.5], [0.7, 0.5]] }).display;
    d = updateNode(d, 'L03', { strands: 3, wireColor: 'brown' }).display;
    d = updateNode(d, 'L04', { strands: 24 }).display;
    const [bush, tree] = takeoff(d).find((x) => x.title === 'Bushes and trees')!.lines;
    expect(bush).toMatchObject({ item: 'Front bush minis multicolor · Multicolor · brown wire', qty: '3 strands', detail: '~10×5 ft', buy: { n: 3, unit: 'strand' } });
    expect(bush.key).toBe('bushes and trees|front bush minis multicolor · multicolor · by the strand');
    expect(tree).toMatchObject({ qty: '24 strands', buy: { n: 24, unit: 'strand' } });
    expect(photoNote(d, d.nodes.L03).text).toBe('3 strands · brown wire');
  });

  it('lists each wire apart; the green one keeps the price key both had', () => {
    let d = buildDisplay('O01 Porch\n  L01 Rail minis multicolor 30ft\n  L02 Rail minis multicolor 20ft\n', { id: 'w' }).display;
    const before = takeoff(d)[0].lines;
    expect(before.map((l) => [l.item, l.qty])).toEqual([['Mini light strings · Multicolor · green wire · 4″ apart', '50 ft']]);
    d = updateNode(d, 'L02', { wireColor: 'white' }).display;
    const after = takeoff(d)[0].lines;
    expect(after.map((l) => [l.item, l.qty])).toEqual([
      ['Mini light strings · Multicolor · green wire · 4″ apart', '30 ft'],
      ['Mini light strings · Multicolor · white wire · 4″ apart', '20 ft'],
    ]);
    expect(after[0].key).toBe(before[0].key);
    expect(after[1].key).toBe('lights along the house|mini light strings · multicolor · white wire · 4″ apart');
  });
});

describe('shopping list for one photo', () => {
  it('lists what is on that photo and what feeds it, using that photo for lengths', () => {
    const back: PhotoView = { id: 'v2', name: 'Back', photoId: 'q', width: 1000, height: 500, feetPerPx: 0.1 };
    let d = addView(plan(), back).display;
    d = setPlacement(d, 'L05', 'v2', { kind: 'path', points: [[0.1, 0.5], [0.3, 0.5]] }).display; // 200 px = 20 ft here
    d = updateNode(d, 'L05', { lengthFt: undefined }).display;
    expect([...photoItems(d, 'v1')].sort()).toEqual(['C01', 'L01', 'L02', 'L06', 'O01']);
    const front = takeoff(d, { viewId: 'v1' });
    expect(front.map((x) => x.title)).toEqual(['Lights along the house', 'Bushes and trees', 'Extension cords']);
    const backList = takeoff(d, { viewId: 'v2' });
    expect(backList).toEqual([
      { title: 'Lights along the house', lines: [expect.objectContaining({ item: 'C9/C7 light strings · Multicolor · green wire · 12″ apart', qty: '~20 ft', ids: ['L05'] })] },
    ]);
  });
});

describe('mega tree', () => {
  it('counts strands and their length from the photo', () => {
    const v: PhotoView = { id: 'v1', name: 'Front', photoId: 'p', width: 1000, height: 1000, feetPerPx: 0.05 };
    let d = addView(buildDisplay('O01 Porch\n  L01 Mega tree\n', { id: 'm' }).display, v).display;
    // Top at y = 100, base from x = 300 to 700 at y = 500: 400 px = 20 ft of slant.
    d = setPlacement(d, 'L01', 'v1', { kind: 'area', points: [[0.5, 0.1], [0.3, 0.5], [0.7, 0.5]] }).display;
    expect(takeoff(d)).toEqual([
      { title: 'Bushes and trees', lines: [expect.objectContaining({ item: 'Mega tree · Warm white · green wire', qty: '16 strands', detail: '~20 ft each ≈ 320 ft of lights', ids: ['L01'], buy: { n: 16, unit: 'strand' } })] },
    ]);
  });
});

describe('plan cards from the photos', () => {
  it("adds a strand's feet from the photo and its bulbs, and what is on no photo yet", () => {
    const d = plan();
    expect(photoNote(d, d.nodes.L02)).toEqual({ text: '~20 ft · 21 bulbs · white wire', missing: false }); // 20 ft measured on the photo; a wire that isn't green
    expect(photoNote(d, d.nodes.L01)).toEqual({ text: '41 bulbs · white wire · 📷 not on a photo', missing: true }); // 40 ft typed
    expect(photoNote(d, d.nodes.L06)).toEqual({ text: undefined, missing: false }); // a bush: bought by the net
    expect(photoNote(d, d.nodes.C01)).toEqual({ text: undefined, missing: false }); // cords are drawn as cables
    expect(photoNote(d, d.nodes.O01).missing).toBe(true);
    const noPhotos = buildDisplay(text, { id: 'n' }).display;
    expect(photoNote(noPhotos, noPhotos.nodes.O01)).toEqual({ text: undefined, missing: false });
  });
});


describe('a run put up more than once (Qty)', () => {
  it('the plan card says the bulbs of one run, "each", like the photo tag; the totals count every copy', () => {
    let d = plan();
    d = updateNode(d, 'L02', { qty: 2 }).display;
    expect(photoNote(d, d.nodes.L02).text).toBe('~20 ft · 21 bulbs each · white wire');
    // The shopping list buys both copies: 20 ft more than with one (the line also has L01's 40 ft).
    const feet = (x: typeof d) => takeoff(x).flatMap((s) => s.lines).find((l) => l.ids.includes('L02'))?.qty;
    expect(feet(plan())).toBe('~60 ft');
    expect(feet(d)).toBe('~80 ft');
  });
});

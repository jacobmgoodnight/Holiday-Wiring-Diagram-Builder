import { describe, expect, it } from 'vitest';
import { setMarks } from '../export/labels';
import { tieKeyText } from '../export/ties';
import { updateNode } from '../model/actions';
import type { Display, Marks } from '../model/types';
import { buildDisplay } from '../outline/build';
import { addView, setPlacement } from '../photo/actions';
import { tieMarks } from '../photo/tieMarks';
import { TIES_H, layoutDisplay } from './layout';
import { layoutToSvg } from './svg';

const text = `# Ties
O01 Garage outlet
  C01 green cord 25ft
    L01 C9 upper peak
  Pathway lights
O02 Porch outlet
  Wreath
`;
function plan(marks?: Marks): Display {
  let d = buildDisplay(text, { id: 't' }).display;
  if (marks) d = setMarks(d, marks);
  if (marks?.stories) d = updateNode(d, 'L01', { story: 2 }).display;
  return d;
}

describe('zip ties on the plan diagram (D81)', () => {
  it('marks off: cards and the SVG are exactly as before', () => {
    const off = layoutDisplay(plan());
    expect(off.tieKey).toBeUndefined();
    expect(off.nodes.some((n) => n.ties || n.tiesText)).toBe(false);
    expect(layoutToSvg(off, 'Plan')).not.toMatch(/tie-row|Zip ties/);
  });

  it('marks on: each item says its ties and each outlet its colour, on a row of its own', () => {
    const before = layoutDisplay(plan());
    const on = layoutDisplay(plan({ colors: true, stories: true }));
    const card = (l: typeof on, id: string) => l.nodes.find((n) => n.nodeId === id)!;
    expect(card(on, 'L01')).toMatchObject({ ties: { color: 'red', count: 2 }, tiesText: '2 red ties' });
    expect(card(on, 'L02')).toMatchObject({ ties: { color: 'brown', count: 1 }, tiesText: '1 brown tie' });
    expect(card(on, 'O01')).toMatchObject({ ties: { color: 'red', count: 0 }, tiesText: 'Red ties' });
    expect(card(on, 'O02').tiesText).toBe('Blue ties');
    // The row adds to the card's height, so nothing overlaps.
    expect(card(on, 'L01').h).toBe(card(before, 'L01').h + TIES_H);
    expect(on.tieKey).toBe('Colour = outlet (brown = stakes, green = trees) · dots = story');
  });

  it('the key says only what is on', () => {
    expect(tieKeyText({ stories: true })).toBe('Dots = story');
    expect(tieKeyText({ colors: true, ground: false, greenery: false })).toBe('Colour = outlet');
    expect(tieKeyText({ colors: true, ground: 'black' })).toBe('Colour = outlet (black = stakes)');
    expect(tieKeyText({})).toBeUndefined();
  });

  it('SVG export and print: dots outlined (white shows), the words beside them, and the key', () => {
    let d = plan({ colors: true, stories: true });
    d = updateNode(d, 'O02', { tieColor: 'white' }).display;
    const svg = layoutToSvg(layoutDisplay(d), 'Plan');
    expect(svg).toContain('Zip ties: Colour = outlet (brown = stakes, green = trees) · dots = story');
    expect(svg).toContain('>2 red ties</text>');
    expect(svg).toContain('>1 white tie</text>');
    // Two dots for the 2nd-story item, each with a dark outline.
    const l01 = svg.slice(svg.indexOf('L01</tspan>'));
    const row = l01.slice(l01.indexOf('<g class="tie-row">'), l01.indexOf('</g>'));
    expect(row.match(/<circle[^>]*fill="#dc2626"[^>]*stroke="#111827"/g)).toHaveLength(2);
    expect(svg).toMatch(/<circle[^>]*fill="#f8fafc"[^>]*stroke="#111827"/);
  });
});

describe('zip ties on the photo (D81)', () => {
  const view = { id: 'v', name: 'Front', photoId: 'p', width: 1400, height: 900 };
  const placed = () => {
    let d = addView(plan({ colors: true, stories: true }), view).display;
    d = setPlacement(d, 'L01', 'v', { kind: 'path', points: [[0.2, 0.2], [0.6, 0.2]] }).display;
    d = setPlacement(d, 'L03', 'v', { kind: 'point', x: 0.5, y: 0.7 }).display;
    return d;
  };
  const marks = (opts: { night: boolean; ties?: boolean; only?: string }) => tieMarks(placed(), view, opts, 1).map((m) => [m.id, m.ties]);

  it('the take-down install sheet shows each item’s ties by its number', () => {
    expect(marks({ night: false, ties: true })).toEqual([
      ['L01', { color: 'red', count: 2 }],
      ['L03', { color: 'blue', count: 1 }],
    ]);
  });

  it('while editing, only the selected item', () => {
    expect(marks({ night: false, ties: true, only: 'L03' })).toEqual([['L03', { color: 'blue', count: 1 }]]);
  });

  it('never unless asked (Save picture, pictures for mockups), and never at night', () => {
    expect(marks({ night: false })).toEqual([]);
    expect(marks({ night: true, ties: true })).toEqual([]);
  });
});

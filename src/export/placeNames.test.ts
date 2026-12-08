import { describe, expect, it } from 'vitest';
import { buildDisplay } from '../outline/build';
import type { Display } from '../model/types';
import { needsPlace, placeChoices, placeGroup, placeName, sameNames } from './placeNames';

const plan = (text: string) => buildDisplay(text, { id: 't' }).display;
const byLabel = (d: Display, label: string, nth = 0) => Object.values(d.nodes).filter((n) => n.label === label)[nth]!;

describe('place names (D93)', () => {
  const d = plan(
    [
      'O01 Outlet',
      '  C9 roofline run',
      '    C9 roofline run',
      '  Net lights (bush)',
      '  Column wrap',
      '  C9 stringer (SPT-1 + sockets)',
      '  Inflatable snowman',
      '  Extension cord',
      'O02 Porch outlet',
      '  Wreath',
    ].join('\n'),
  );

  it('a drawn run with its preset name gets "Garage C9", and a second one is kept apart', () => {
    const run = byLabel(d, 'C9 roofline run');
    expect(placeGroup(run)).toBe('roof');
    expect(needsPlace(d, run)).toBe(true);
    expect(placeName(d, run, 'Garage')).toBe('Garage C9');
    const named = { ...d, nodes: { ...d.nodes, [run.id]: { ...run, label: 'Garage C9' } } };
    expect(placeName(named, byLabel(d, 'C9 roofline run', 1), 'Garage')).toBe('Garage C9 2');
  });

  it('a new place replaces the old one instead of piling up', () => {
    const run = { ...byLabel(d, 'C9 roofline run'), label: 'Garage C9' };
    expect(placeName(d, run, 'Peak')).toBe('Peak C9');
    expect(placeName(d, { ...run, label: 'Garage C9 2' }, 'Peak')).toBe('Peak C9');
  });

  it('keeps the words that decide what a thing is: a stringer, net lights on a bush, a column wrap', () => {
    expect(placeName(d, byLabel(d, 'C9 stringer (SPT-1 + sockets)'), 'Garage')).toBe('Garage C9 stringer');
    const net = byLabel(d, 'Net lights (bush)');
    expect(placeGroup(net)).toBe('plants');
    expect(placeName(d, net, 'Left bush')).toBe('Left bush net lights');
    const wrap = byLabel(d, 'Column wrap');
    expect(placeGroup(wrap)).toBe('column');
    expect(placeName(d, wrap, 'Left column')).toBe('Left column wrap');
    expect(placeName(d, wrap, 'Porch post')).toBe('Porch post wrap');
  });

  it('outlets get "Front porch outlet"; your own names are kept after the place', () => {
    const outlet = byLabel(d, 'Outlet');
    expect(placeName(d, outlet, 'Front porch')).toBe('Front porch outlet');
    expect(placeName(d, byLabel(d, 'Inflatable snowman'), 'Porch')).toBe('Porch Inflatable snowman');
  });

  it('only offered while a name is a preset’s or shared; never for gear', () => {
    expect(needsPlace(d, byLabel(d, 'Inflatable snowman'))).toBe(false);
    expect(needsPlace(d, byLabel(d, 'Porch outlet'))).toBe(false);
    expect(needsPlace(d, byLabel(d, 'Wreath'))).toBe(true);
    const cord = byLabel(d, 'Extension cord');
    expect(placeGroup(cord)).toBeUndefined();
    expect(needsPlace(d, cord)).toBe(false);
    expect(placeChoices(d, cord)).toEqual([]);
    expect(placeChoices(d, byLabel(d, 'Outlet')).map((c) => c.place)).toContain('Front porch');
  });

  it('lists names shared by two or more things, most first', () => {
    expect(sameNames(d)).toEqual([{ name: 'C9 roofline run', ids: [byLabel(d, 'C9 roofline run').id, byLabel(d, 'C9 roofline run', 1).id] }]);
    expect(sameNames(d, [byLabel(d, 'C9 roofline run').id])).toEqual([]);
  });
});

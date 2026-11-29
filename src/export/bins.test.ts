import { describe, expect, it } from 'vitest';
import { updateNode } from '../model/actions';
import { buildDisplay } from '../outline/build';
import { binsOf, itemsInBin, nextBinName, whereIs } from './bins';

const base = () => {
  let d = buildDisplay('O01 Porch outlet\n  C01 green cord 25ft\n    L01 C9 roofline run\n  L02 Wreath\n  S01 3-way splitter\n', { id: 'b' }).display;
  d = updateNode(d, 'C01', { storage: 'Bin 10' }).display;
  d = updateNode(d, 'L01', { storage: 'bin  2', location: 'Garage peak', packed: true }).display;
  d = updateNode(d, 'L02', { storage: 'Bin 2' }).display;
  return d;
};

describe('storage bins', () => {
  it('groups items by storage spot, however it was typed, in natural order', () => {
    const { bins, loose } = binsOf(base());
    expect(bins.map((b) => [b.name, b.items, b.packed])).toEqual([
      ['bin 2', ['L01', 'L02'], 1],
      ['Bin 10', ['C01'], 0],
    ]);
    expect(loose).toEqual(['S01']); // outlets are never packed
    expect(itemsInBin(base(), 'BIN 2')).toEqual(['L01', 'L02']);
    expect(nextBinName(base())).toBe('Bin 1');
  });

  it('finds where something is stored', () => {
    expect(whereIs(base(), 'garage')).toEqual([{ id: 'L01', bin: 'bin  2' }]);
    expect(whereIs(base(), 's01')).toEqual([{ id: 'S01', bin: undefined }]);
    expect(whereIs(base(), '')).toEqual([]);
  });
});

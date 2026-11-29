import { describe, expect, it } from 'vitest';
import { buildDisplay } from '../outline/build';
import { syncFromModel } from '../outline/sync';
import { addNode, nextNodeId, updateNode } from './actions';
import { gearElsewhere, gearHighs, gearList, nextGearId, renumberNode, withGearHighs } from './gear';

const plan = (id: string, text: string) => ({ id, title: text.split('\n')[0].slice(2), display: buildDisplay(text, { id }).display });
const xmas = () => plan('x', '# Christmas 2026\nO01 Porch\n  C01 green cord 25ft\n  C02 black cord 10ft\n  S01 3-way splitter\n');
const hween = () => plan('h', '# Halloween 2026\nO01 Porch\n  C01 green cord 25ft\n  C02 green cord 6ft\n    L01 Fog machine\n');

describe('gear shared across plans', () => {
  it('numbers new gear past every plan, but lights stay per plan', () => {
    const highs = gearHighs([xmas(), hween()]);
    expect(highs).toEqual({ C: 2, S: 1 }); // outlets and lights are not gear
    const h = withGearHighs(hween().display, { ...highs, C: 7 });
    expect(nextNodeId(h, 'cord')).toBe('C08');
    expect(nextNodeId(h, 'splitter')).toBe('S02'); // S01 is Christmas's splitter
    expect(nextNodeId(h, 'load')).toBe('L02');
    // Remembered with the plan through the outline, so it holds after a reload.
    const added = addNode(h, { kind: 'cord', label: 'cord' }, { parent: 'O01' });
    expect(added.nodeId).toBe('C08');
    expect(Object.keys(syncFromModel(added.display).result.display.nodes)).toContain('C08');
    // Example plans never take part.
    expect(gearHighs([plan('e', '# Christmas 2026 (example)\nO01 Porch\n  C09 cord\n')])).toEqual({});
  });

  it('lists gear by number with the plans using it, and flags numbers that mean different things', () => {
    const list = gearList([xmas(), hween()]);
    expect(list.map((g) => [g.id, g.uses.map((u) => u.planTitle), g.clash])).toEqual([
      ['C01', ['Christmas 2026', 'Halloween 2026'], false], // the same 25 ft green cord
      ['C02', ['Christmas 2026', 'Halloween 2026'], true], // 10 ft black here, 6 ft green there
      ['S01', ['Christmas 2026'], false],
    ]);
    // Gear from other plans you can plug in here, number and all (not the clashing C02).
    expect(gearElsewhere([xmas(), hween()], hween().display).map((g) => g.id)).toEqual(['S01']);
  });

  it('renumbers an item in one plan, keeping what plugs into it', () => {
    const h = hween().display;
    const id = nextGearId('cord', gearHighs([xmas(), hween()]), h);
    expect(id).toBe('C03');
    const r = renumberNode(h, 'C02', id).display;
    expect(r.nodes.C02).toBeUndefined();
    expect(r.links.find((l) => l.to === 'L01')!.from).toBe('C03');
    const text = syncFromModel(r).text;
    expect(text).toContain('C03 green cord 6ft\n    L01 Fog machine');
    expect(gearList([xmas(), { ...hween(), display: r }]).some((g) => g.clash)).toBe(false);
    expect(() => renumberNode(h, 'C02', 'C01')).toThrow(/already/);
    expect(updateNode(r, 'C03', { label: 'x' }).display.nodes.C03.label).toBe('x');
  });
});

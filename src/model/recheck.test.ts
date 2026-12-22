import { describe, it, expect } from 'vitest';
import { buildDisplay } from '../outline/build';
import { syncFromModel } from '../outline/sync';
import { takeoff, bulbTally } from '../export/takeoff';
import { budget } from '../export/prices';
import { replug, unplug } from './actions';
import { reconcileEdits } from './recheck';

const plan = (text: string) => buildDisplay(text, { id: 'field' }).display;
describe('field accuracy', () => {
  it('clears a moved feed and its descendants only, including after saving', () => {
    const d = plan('O01 Porch [installed]\n  C01 Cord [installed]\n    L01 C9 stringer [verified]\n  L02 Wreath [installed]\nO02 Garage\n');
    for (const move of [unplug(d, 'C01'), replug(d, 'C01', {parent:'O02'})]) {
      const next = syncFromModel(reconcileEdits(d, move.display)).result.display;
      expect(next.nodes.C01.status).toBe('planned');
      expect(next.nodes.L01.status).toBe('planned');
      expect(next.nodes.L02.status).toBe('installed');
      expect(d.nodes.L01.status).toBe('verified');
    }
  });
  it('counts every copy of cords, plugs and bulbs, excluding retired strands', () => {
    const d = plan('O01 Porch\n  C01 SPT-1 zip cord 30ft x3\n    L01 Front C9 stringer 20ft x3\n  L02 Old C9 stringer 60ft [retired]\n');
    d.nodes.C01.outputs = 3;
    d.nodes.L01.outputs = 1;
    const lines = takeoff(d).flatMap(s => s.lines);
    expect(lines[0].detail).toContain('3 male plugs + 3 females');
    expect(lines[1]).toMatchObject({qty:'90 ft',detail:'6 inline females + 3 end females'});
    expect(bulbTally(d)).toMatchObject({runs:1, bulbs:63});
  });
  it('keeps the original purchased quantity on an older plan through an edit and reload', () => {
    const d = plan('O01 Porch\n  L01 C9 stringer 60ft\n');
    const key = takeoff(d)[0].lines[0].key!;
    d.bought = { [key]:true };
    const next = structuredClone(d);
    next.nodes.L01.lengthFt = 120;
    const saved = syncFromModel(reconcileEdits(d, next)).result.display;
    expect(budget(takeoff(saved),{[key]:1},saved.bought,saved.purchased)).toMatchObject({total:132,spent:66});
  });
});

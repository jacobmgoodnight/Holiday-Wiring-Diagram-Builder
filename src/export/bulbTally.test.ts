import { describe, expect, it } from 'vitest';
import { buildDisplay } from '../outline/build';
import { bulbTally } from './takeoff';

describe('counting bulbs', () => {
  it('counts the strands with a length, like the shopping list; strands without one are counted as missing', () => {
    const d = buildDisplay('# Christmas\nO01 Porch\n  L01 C9 roofline run 25ft\n    L02 C9 roofline run 25ft\n  L03 Mini lights 50ft\n  L04 C9 roofline run\n', { id: 'b' }).display;
    const t = bulbTally(d);
    // 25 ft at 12″: 26 bulbs each; 50 ft of minis at 4″: 151.
    expect(t).toEqual({ bulbs: 26 + 26 + 151, runs: 4, counted: 3, approx: false });
    expect(bulbTally(buildDisplay('# Halloween\nO01 Porch\n  L01 Inflatable\n', { id: 'h' }).display)).toEqual({ bulbs: 0, runs: 0, counted: 0, approx: false });
  });
});

import { describe, expect, it } from 'vitest';
import { metaOf } from '../diagram/layout';
import { updateNode } from '../model/actions';
import { copyForNextYear } from '../model/season';
import { buildDisplay } from '../outline/build';
import { takeoff } from './takeoff';
import { displayToWorkbook, workbookToDisplay } from './workbook';

const text = '# Fix 2026\nO01 Porch outlet\n  C01 green cord 25ft\n    L01 C9 roofline run\n  L02 Wreath\n';

describe('needs fixing', () => {
  it('puts flagged items at the top of the shopping list, even when only listing new things', () => {
    let d = buildDisplay(text, { id: 'f' }).display;
    d = updateNode(d, 'C01', { fix: 'cut near the plug' }).display;
    d = updateNode(d, 'L02', { fix: 'Needs fixing' }).display;
    const s = takeoff(d);
    expect(s[0].title).toBe('Fix or replace');
    expect(s[0].lines.map((l) => [l.item, l.qty, l.detail])).toEqual([
      ['C01 green cord 25 ft', 'fix or replace', 'cut near the plug'],
      ['L02 Wreath', 'fix or replace', 'Needs fixing'],
    ]);
    expect(takeoff(d, { onlyNew: true })[0].title).toBe('Fix or replace');
    expect(metaOf(d.nodes.C01)).toContain('🔧 needs fixing');
  });

  it('carries into next year (and through Excel), cleared once fixed', () => {
    let d = buildDisplay(text, { id: 'f' }).display;
    d = updateNode(d, 'C01', { fix: '3 bulbs out', status: 'installed', packed: true }).display;
    const next = copyForNextYear(d, 'f27', 'Fix 2027');
    expect(next.nodes.C01).toMatchObject({ fix: '3 bulbs out', status: 'planned' });
    expect(next.nodes.C01.packed).toBeUndefined();
    expect(workbookToDisplay(displayToWorkbook(d), 'x').display.nodes.C01.fix).toBe('3 bulbs out');
    const fixed = updateNode(next, 'C01', { fix: undefined }).display;
    expect(takeoff(fixed).some((s) => s.title === 'Fix or replace')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { copyForNextYear } from '../model/season';
import { buildDisplay } from '../outline/build';
import { syncFromModel } from '../outline/sync';
import { budget } from './prices';
import { takeoff, takeoffRows, takeoffText } from './takeoff';

const plan = () => buildDisplay('# Prices 2026\nO01 Porch\n  C01 green cord 25ft\n  C02 green cord 25ft\n  S01 3-way splitter\n', { id: 'p' }).display;

describe('prices and budget', () => {
  it('adds up unit price × how many, and what is bought', () => {
    const s = takeoff(plan());
    const cords = s.find((x) => x.title === 'Extension cords')!.lines[0];
    const splitter = s.find((x) => x.title === 'Splitters, timers and controllers')!.lines[0];
    expect(cords.buy).toEqual({ n: 2, unit: 'cord' });
    const prices = { [cords.key!]: 12.5 };
    expect(budget(s, prices)).toEqual({ total: 25, spent: 0, unpriced: 1 });
    const all = { ...prices, [splitter.key!]: 6.99 };
    expect(budget(s, all, { [cords.key!]: true })).toEqual({ total: 31.99, spent: 25, unpriced: 0 });
    expect(takeoffText('P', s, all)).toContain('- 25 ft green extension cord: × 2 · $25.00 [C01, C02]');
    const rows = takeoffRows(s, all, { [cords.key!]: true });
    expect(rows[0].slice(-5)).toEqual(['buy', 'unit', 'unit price', 'cost', 'bought']);
    expect(rows.find((r) => r[1] === '25 ft green extension cord')!.slice(-5)).toEqual(['2', 'cord', '12.50', '25.00', 'yes']);
  });

  it('keeps prices with the plan and into next year; bought starts fresh', () => {
    const key = takeoff(plan()).find((x) => x.title === 'Extension cords')!.lines[0].key!;
    const d = { ...plan(), prices: { [key]: 12.5 }, bought: { [key]: true } };
    const saved = syncFromModel(d).result.display; // survives the outline round trip
    expect(saved.prices).toEqual({ [key]: 12.5 });
    expect(saved.bought).toEqual({ [key]: true });
    const next = copyForNextYear(saved, 'p27', 'Prices 2027');
    expect(next.prices).toEqual({ [key]: 12.5 });
    expect(next.bought).toBeUndefined();
  });
});

import { expect, it } from 'vitest';
import { cablePin, fieldBadges, type FieldPin } from './fieldBadges';
import type { Pt } from './geometry';

it.each(['install', 'tote'])('keeps a crowded %s photo legible at the edges and shared plugs', mode => {
  const pins: FieldPin[] = Array.from({length: 23}, (_, i) => ({
    id: 'L' + (i + 1), label: mode === 'install' ? String(i + 1) : 'L' + String(i + 1).padStart(2, '0'),
    at: i < 4 ? [0, 0] : i < 10 ? [1778, 998] : [1250 + (i % 6) * 24, 850 + (i % 3) * 6],
  }));
  const badges = fieldBadges(pins, 1780, 1000, 2);
  expect(badges.map(b => b.label)).toEqual(pins.map(p => p.label));
  badges.forEach(({x,y,half}, i) => {
    expect(x - half).toBeGreaterThan(0);
    expect(y - 12).toBeGreaterThan(0);
    expect(x + half).toBeLessThan(890);
    expect(y + 12).toBeLessThan(500);
    for (const b of badges.slice(0,i)) {
      expect(Math.abs(b.x - x) >= half + b.half + 5 || Math.abs(b.y - y) >= 29).toBe(true);
    }
  });
  expect(fieldBadges(pins.map(p => ({...p, at: p.at.map(v => v / 2) as Pt})), 890, 500, 1)).toEqual(badges);
});

it('points into each run when two runs share a plug', () => {
  const badges = fieldBadges([
    {id: 'L01', label: '1', at: [100,100], path: [[100,100],[300,100]]},
    {id: 'L02', label: '2', at: [100,100], path: [[100,100],[100,160]]},
  ], 890, 500, 1);
  expect(badges.map(b => b.at)).toEqual([[140,100],[100,121]]);
});

it('puts an unplaced cord on the curved wire, including its sag', () => {
  expect(cablePin({from: [0, 0], to: [100, 0], via:['C01'], parentId:'O01', childId:'L01', color:'#000'}, 0.5)).toEqual([50, 9]);
});

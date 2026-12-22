/**
 * Prices and budget (pure): unit prices you enter on the shopping list, times how many of
 * each you buy, and what you have ticked as bought.
 */
import type { Display } from '../model/types';
import type { TakeoffLine, TakeoffSection } from './takeoff';

export interface Budget {
  /** Lines with a price: their cost. */
  total: number;
  /** Ticked as bought. */
  spent: number;
  /** Lines you can price that have no price yet. */
  unpriced: number;
}

export const lineCost = (n: number, price: number | undefined) => (price === undefined ? undefined : Math.round(n * price * 100) / 100);

/** Never credit an increase in required material as another purchase. */
export function covered(line: TakeoffLine, bought: Record<string, boolean>, purchased?: Display['purchased']) {
  if (!line.key || !bought[line.key] || !line.buy) return 0;
  const saved = purchased?.[line.key];
  if (!saved) return line.buy.n; // legacy tick, migrated before the next edit
  return saved.unit === line.buy.unit ? Math.min(saved.n, line.buy.n) : 0;
}

export function budget(sections: TakeoffSection[], prices: Record<string, number> = {}, bought: Record<string, boolean> = {}, purchased?: Display['purchased']): Budget {
  let total = 0;
  let spent = 0;
  let unpriced = 0;
  for (const s of sections)
    for (const l of s.lines) {
      if (!l.buy || !l.key) continue;
      const cost = lineCost(l.buy.n, prices[l.key]);
      if (cost === undefined) {
        unpriced++;
        continue;
      }
      total += cost;
      spent += lineCost(covered(l, bought, purchased), prices[l.key]) ?? 0;
    }
  return { total: Math.round(total * 100) / 100, spent: Math.round(spent * 100) / 100, unpriced };
}

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
export const fmtMoney = (v: number) => money.format(v);

/** "string", "strings". */
export const unitName = (unit: string, n: number) => (n === 1 || unit === 'ft' || unit === 'each' ? unit : `${unit}s`);

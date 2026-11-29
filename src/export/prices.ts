/**
 * Prices and budget (pure): unit prices you enter on the shopping list, times how many of
 * each you buy, and what you have ticked as bought.
 */
import type { TakeoffSection } from './takeoff';

export interface Budget {
  /** Lines with a price: their cost. */
  total: number;
  /** Ticked as bought. */
  spent: number;
  /** Lines you can price that have no price yet. */
  unpriced: number;
}

export const lineCost = (n: number, price: number | undefined) => (price === undefined ? undefined : Math.round(n * price * 100) / 100);

export function budget(sections: TakeoffSection[], prices: Record<string, number> = {}, bought: Record<string, boolean> = {}): Budget {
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
      if (bought[l.key]) spent += cost;
    }
  return { total: Math.round(total * 100) / 100, spent: Math.round(spent * 100) / 100, unpriced };
}

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
export const fmtMoney = (v: number) => money.format(v);

/** "string", "strings". */
export const unitName = (unit: string, n: number) => (n === 1 || unit === 'ft' || unit === 'each' ? unit : `${unit}s`);

import { useMemo, useState } from 'react';
import { toCsv } from '../export/csv';
import { budget, covered, fmtMoney, lineCost, unitName } from '../export/prices';
import { type TakeoffLine, takeoff, takeoffRows, takeoffText } from '../export/takeoff';
import type { Display } from '../model/types';
import { Sheet } from './Sheet';

interface Props {
  display: Display;
  onDownloadCsv: (csv: string, photoName?: string) => void;
  /** Jump to an item (select it). */
  onPick?: (id: string) => void;
  /** Start with one photo's list (opened from that photo). */
  initialViewId?: string;
  /** Set (or clear) a unit price for a line. */
  onPrice: (key: string, price: number | undefined) => void;
  /** Tick a line as bought (or not). */
  onBought: (key: string, bought: boolean, quantity: TakeoffLine['buy']) => void;
  onClose: () => void;
}

/** A price box that saves when you leave it or press Enter. */
function PriceInput({ value, label, onCommit }: { value?: number; label: string; onCommit: (v: number | undefined) => void }) {
  const shown = value !== undefined ? value.toFixed(2) : '';
  return (
    <input
      key={shown}
      className="sl-price-input"
      type="number"
      inputMode="decimal"
      min={0}
      step="0.01"
      aria-label={label}
      placeholder="0.00"
      defaultValue={shown}
      onBlur={(e) => {
        const v = e.target.value.trim();
        const n = v === '' ? undefined : Math.max(0, Number(v));
        if (n === undefined || Number.isFinite(n)) {
          if ((n ?? -1) !== (value ?? -1)) onCommit(n);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

/**
 * What to buy: feet of lights, bulbs, zip cord and females, cords by length, gear, props.
 * Add prices to see what it costs, and tick what you have bought.
 */
export function ShoppingSheet({ display, onDownloadCsv, onPick, initialViewId, onPrice, onBought, onClose }: Props) {
  const [onlyNew, setOnlyNew] = useState(false);
  const views = display.views ?? [];
  const [viewId, setViewId] = useState(views.some((v) => v.id === initialViewId) ? initialViewId : undefined);
  const [copied, setCopied] = useState(false);
  const sections = useMemo(() => takeoff(display, { onlyNew, viewId }), [display, onlyNew, viewId]);
  const view = views.find((v) => v.id === viewId);
  const prices = display.prices ?? {};
  const ticks = display.bought ?? {};
  const bought = Object.fromEntries(sections.flatMap(s => s.lines.map(l => [
    l.key, l.buy ? covered(l, ticks, display.purchased) >= l.buy.n : !!(l.key && ticks[l.key]),
  ])));
  const text = takeoffText(view ? `${display.title} · ${view.name}` : display.title, sections, prices);
  const b = budget(sections, prices, ticks, display.purchased);
  // Ticks alone made a row of $0.00 totals (D106): a total shows once something has a price.
  const anyPriced = b.total > 0;

  const priceRow = (l: TakeoffLine) => {
    if (!l.buy || !l.key) return null;
    const price = prices[l.key];
    const cost = lineCost(l.buy.n, price);
    return (
      <div className="sl-price">
        <span>
          {l.buy.n} {unitName(l.buy.unit, l.buy.n)} ×
        </span>
        <span className="sl-dollar">$</span>
        <PriceInput value={price} label={`Price per ${l.buy.unit} for ${l.item}`} onCommit={(v) => onPrice(l.key!, v)} />
        {cost !== undefined && <b className="sl-cost">= {fmtMoney(cost)}</b>}
      </div>
    );
  };

  return (
    <Sheet title="Shopping list" onClose={onClose} className="shopping-sheet">
      <div className="shopping-opts">
        {views.length > 0 && (
          <label className="field shopping-photo">
            <span>For</span>
            <select aria-label="Which photo" value={viewId ?? ''} onChange={(e) => setViewId(e.target.value || undefined)}>
              <option value="">Everything in the plan</option>
              {views.map((v) => (
                <option key={v.id} value={v.id}>
                  What “{v.name}” needs
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />
          Only items marked “New this year”
        </label>
      </div>
      {sections.length > 0 && (
        <p className="sl-budget" role="status" aria-label="Budget">
          {anyPriced ? (
            <>
              <b>Total {fmtMoney(b.total)}</b> · bought {fmtMoney(b.spent)} · left to buy {fmtMoney(b.total - b.spent)}
              {b.unpriced > 0 && <span className="muted"> · {b.unpriced} without a price</span>}
            </>
          ) : (
            <span className="muted">
              Add prices to see a total{b.unpriced > 0 ? ` (${b.unpriced} without a price)` : ''}; tick lines as you buy them.
            </span>
          )}
        </p>
      )}
      {sections.length ? (
        sections.map((s) => (
          <section key={s.title} className="shopping-section" aria-label={s.title}>
            <h3>{s.title}</h3>
            <ul>
              {s.lines.map((l) => (
                <li key={l.item} className={l.key && bought[l.key] ? 'bought' : ''}>
                  <div className="sl-row">
                    {l.buy && l.key ? (
                      <label className="sl-item sl-check">
                        <input type="checkbox" checked={!!bought[l.key]} onChange={(e) => onBought(l.key!, e.target.checked, l.buy)} aria-label={`Bought: ${l.item}`} />
                        <span>{l.item}</span>
                      </label>
                    ) : (
                      <span className="sl-item">{l.item}</span>
                    )}
                    <b className="sl-qty">{l.qty}</b>
                  </div>
                  {l.detail && <div className="sl-detail">{l.detail}</div>}
                  {l.buy && l.key && ticks[l.key] && !bought[l.key] && (
                    <small>Previously bought {covered(l, ticks, display.purchased)} of {l.buy.n} {l.buy.unit}. Check again after buying the rest.</small>
                  )}
                  {priceRow(l)}
                  <div className="sl-ids">
                    {l.ids.map((id) =>
                      onPick ? (
                        <button key={id} type="button" className="dn-id link" onClick={() => onPick(id)}>
                          {id}
                        </button>
                      ) : (
                        <span key={id} className="dn-id">
                          {id}
                        </span>
                      ),
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="muted">
          {onlyNew ? 'Nothing is marked “New this year”.' : view ? `Nothing is on “${view.name}” yet.` : 'Nothing to list yet: add lights and cords to the plan or the photo.'}
        </p>
      )}
      <p className="muted small">
        Feet come from each item’s length, or from the photo once it is measured (~). Photo lengths are estimates: measure before you buy. Prices are
        kept with the plan (and by Copy for next year); the bought ticks start fresh each year.
      </p>
      <div className="row confirm-row">
        <button
          type="button"
          disabled={!sections.length}
          onClick={() =>
            void navigator.clipboard?.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? 'Copied' : 'Copy as text'}
        </button>
        <button type="button" disabled={!sections.length} onClick={() => onDownloadCsv(toCsv(takeoffRows(sections, prices, bought)), view?.name)}>
          Download CSV
        </button>
      </div>
    </Sheet>
  );
}

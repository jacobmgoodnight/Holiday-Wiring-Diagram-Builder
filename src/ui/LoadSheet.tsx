import { useMemo } from 'react';
import { attentionCount, basisText, formatAmps, formatWatts, LOAD_DISCLAIMER, loadReport, ratingText, type Attention } from '../loads/loads';
import type { Display } from '../model/types';
import { Sheet } from './Sheet';

const SEVERITY: Record<Attention['severity'], string> = {
  warn: 'Fix before installing',
  check: 'Fill in or confirm',
  note: 'Good to know',
};

/**
 * Load check: watts per circuit against 80% of its breaker, ratings, and what needs attention.
 * A planning aid: the disclaimer is always at the top.
 */
export function LoadSheet({ display, onPick, onClose }: { display: Display; onPick: (id: string) => void; onClose: () => void }) {
  const report = useMemo(() => loadReport(display), [display]);
  const count = attentionCount(report);
  const { total } = report;

  return (
    <Sheet title="Load check" onClose={onClose} className="load-sheet">
      <p className="load-disclaimer" role="note">
        {LOAD_DISCLAIMER}
      </p>
      <p className="load-basis muted small" aria-label="Where the numbers come from">
        Where the numbers come from: <b>entered</b> means typed in (from a label or spec sheet, as far as this app knows); <b>~</b> means an
        estimate, a typical value for that kind of item. Ratings say whether they are from the item&apos;s label or typical. Nothing here is
        measured or checked.
      </p>
      <p className="load-total">
        Everything plugged in: <strong>{total.unknown.length ? 'at least ' : ''}{formatWatts(total.watts, total.approx)}</strong> ({formatAmps(total.watts / 120, total.approx)} at 120 V)
        {total.unknown.length > 0 && (
          <span className="muted small">
            {' '}
            · {total.unknown.length} {total.unknown.length === 1 ? 'item has' : 'items have'} no watts yet
          </span>
        )}
      </p>

      <section aria-label="Circuits">
        <h3>Circuits</h3>
        {report.circuits.length === 0 ? (
          <p className="muted">No outlets yet.</p>
        ) : (
          <ul className="load-circuits">
            {report.circuits.map((c) => {
              const pct = Math.round(c.share * 100);
              return (
                <li key={c.key} className={c.over ? 'over' : undefined}>
                  <button type="button" className="load-circuit-name" onClick={() => onPick(c.outletIds[0]!)}>
                    {c.name}
                    {c.shared && <span className="muted small"> · {c.outletIds.join(', ')}</span>}
                  </button>
                  <div className="load-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pct, 100)} aria-label={`${c.name}: ${pct}% of its 80% limit`}>
                    <div style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <span className="small">
                    {c.unknown.length ? 'at least ' : ''}
                    {formatWatts(c.watts, c.approx)} of {formatWatts(c.limitWatts)} ({pct}%) · {formatAmps(c.amps, c.approx)} · {c.breakerAmps} A breaker
                    {c.breakerAssumed ? ' (assumed)' : ''}
                    {c.over ? ' · over' : ''}
                  </span>
                  {basisText(c) && <span className="muted small">Watts: {basisText(c)}</span>}
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted small">The limit is 80% of the breaker, because holiday lights run for hours: 1,440 W on 15 A, 1,920 W on 20 A.</p>
      </section>

      {report.ratings.length > 0 && (
        <section aria-label="Ratings">
          <h3>Cord and splitter ratings</h3>
          <ul className="load-ratings">
            {report.ratings.map((r) => (
              <li key={r.id} className={r.over ? 'over' : undefined}>
                <button type="button" onClick={() => onPick(r.id)}>
                  {r.id} {r.label}: {r.unknown.length ? 'at least ' : ''}
                  {formatAmps(r.amps, r.approx)} through it, {ratingText(r)}
                  {r.over ? ' · over' : ''}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Needs attention">
        <h3>Needs attention{count ? ` (${count})` : ''}</h3>
        {report.attention.length === 0 && <p className="muted">Nothing to check.</p>}
        {report.attention.map((a) => (
          <div key={a.kind} className={`attention attention-${a.severity}`}>
            <h4>
              {a.title} <span className="muted small">· {SEVERITY[a.severity]}</span>
            </h4>
            <ul>
              {a.items.map((item, i) => (
                <li key={`${item.id}-${i}`}>
                  <button type="button" onClick={() => onPick(item.id)}>
                    {item.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </Sheet>
  );
}

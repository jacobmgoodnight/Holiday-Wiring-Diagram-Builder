import { useState } from 'react';
import { binsOf } from '../export/bins';
import { labelSub } from '../export/labels';
import { quantitySuffix } from '../export/installSteps';
import { tieKeyText, tiesFor, tiesText } from '../export/ties';
import type { Display } from '../model/types';
import { TieDots } from './TieDots';

type Size = 'four' | 'two';
const SIZE_NAME: Record<Size, string> = {
  four: '4 per page (4¼ × 5½ in)',
  two: '2 per page (8½ × 5½ in)',
};

/**
 * One label per storage bin: its name big, and what goes in it. Print or save as PDF.
 * With zip-tie marks on, each item also shows its ties (dots and words), so what comes out of
 * the bin can be matched to its outlet and story; a key line says what the colours mean.
 */
export function BinLabels({ display, onClose }: { display: Display; onClose: () => void }) {
  const [size, setSize] = useState<Size>('four');
  const { bins } = binsOf(display);
  const tieKey = tieKeyText(display.marks);
  return (
    <div className="labels-page" role="dialog" aria-modal="true" aria-label="Bin labels">
      <div className="labels-controls no-print">
        <div className="labels-head">
          <span className="labels-title">
            <strong>Bin labels</strong>
            <span className="labels-plan">{display.title}</span>
          </span>
          <button type="button" onClick={onClose} aria-label="Close bin labels">
            ✕
          </button>
        </div>
        <div className="labels-opts">
          <label className="field">
            <span>Size</span>
            <select aria-label="Bin label size" value={size} onChange={(e) => setSize(e.target.value as Size)}>
              {(Object.keys(SIZE_NAME) as Size[]).map((s) => (
                <option key={s} value={s}>
                  {SIZE_NAME[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="labels-actions">
          <button type="button" className="primary" onClick={() => window.print()}>
            🖨 Print or save as PDF
          </button>
          <span className="muted small">
            {bins.length} bin{bins.length === 1 ? '' : 's'}. Tape one to each bin, on the end you see on the shelf.
          </span>
        </div>
      </div>
      <div className={`bin-labels ${size} print-area`}>
        {bins.map((b) => {
          const withTies = b.items.some((id) => tiesFor(display, id));
          return (
            <article key={b.name} className="bin-label" aria-label={`Bin label ${b.name}`}>
              <header>
                <h2>{b.name}</h2>
                <span>
                  {display.title} · {b.items.length} item{b.items.length === 1 ? '' : 's'}
                </span>
                {tieKey && withTies ? <span className="bin-tie-key">Zip ties: {tieKey}</span> : null}
              </header>
              <ul>
                {b.items.map((id) => {
                  const n = display.nodes[id];
                  const sub = labelSub(n);
                  const ties = tiesFor(display, id);
                  return (
                    <li key={id}>
                      {/* Names first (D91): the name, then the code small. */}
                      <b>{n.label.trim() || id}{quantitySuffix(n)}</b>
                      {n.label.trim() ? <span className="bin-code"> {id}</span> : null}
                      {sub !== n.label ? <span className="bin-sub"> · {sub}</span> : null}
                      {ties ? (
                        <span className="bin-ties">
                          {' · '}
                          <TieDots ties={ties} trailing decorative />
                          {tiesText(ties)}{n.kind === 'cord' ? ' at each end' : ''}{quantitySuffix(n) ? ' per copy' : ''}
                        </span>
                      ) : null}
                      {n.fix ? ' 🔧' : ''}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}

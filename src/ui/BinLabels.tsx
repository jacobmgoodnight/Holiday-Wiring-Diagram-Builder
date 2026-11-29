import { useState } from 'react';
import { binsOf } from '../export/bins';
import { labelSub } from '../export/labels';
import type { Display } from '../model/types';

type Size = 'four' | 'two';
const SIZE_NAME: Record<Size, string> = {
  four: '4 per page (4¼ × 5½ in)',
  two: '2 per page (8½ × 5½ in)',
};

/** One label per storage bin: its name big, and what goes in it. Print or save as PDF. */
export function BinLabels({ display, onClose }: { display: Display; onClose: () => void }) {
  const [size, setSize] = useState<Size>('four');
  const { bins } = binsOf(display);
  return (
    <div className="labels-page" role="dialog" aria-modal="true" aria-label="Bin labels">
      <div className="labels-controls no-print">
        <div className="labels-head">
          <strong>Bin labels · {display.title}</strong>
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
        {bins.map((b) => (
          <article key={b.name} className="bin-label" aria-label={`Bin label ${b.name}`}>
            <header>
              <h2>{b.name}</h2>
              <span>
                {display.title} · {b.items.length} item{b.items.length === 1 ? '' : 's'}
              </span>
            </header>
            <ul>
              {b.items.map((id) => {
                const n = display.nodes[id];
                const sub = labelSub(n);
                return (
                  <li key={id}>
                    <b>{id}</b> {n.label}
                    {sub !== n.label ? <span className="bin-sub"> · {sub}</span> : null}
                    {n.fix ? ' 🔧' : ''}
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}

import type { ReactNode } from 'react';
import { toneOf } from '../diagram/layout';
import type { DisplayNode } from '../model/types';
import type { MenuEntry } from './ItemMenu';

interface Props {
  node: DisplayNode;
  /** Phone: the details sheet is open. */
  detailsOpen?: boolean;
  /** Phone only: show a Details button. */
  onDetails?: () => void;
  onPlugIn: () => void;
  /** The one action that fits this item here (+ Female, + Into S01, Draw on photo…). */
  lead?: MenuEntry;
  /** ⋯: every action, as the right-click / press-and-hold menu (D103). */
  onMore: (at: { x: number; y: number }) => void;
  onRename: () => void;
  onClose: () => void;
  /** Something to fix now (a cord that no longer reaches), above the buttons. */
  alert?: ReactNode;
  /** A line about it ("🔗 Front → Left side": one strand drawn in parts). */
  note?: string;
  /** Places to name it by, one tap each (D93): shown while it has a preset's name or shares one. */
  places?: { place: string; name: string }[];
  onPlace?: (name: string) => void;
}

/**
 * The selected item (D103): its name, then three buttons: + Plug in, the one action that fits
 * it here, and ⋯ for everything else (the same menu as a right-click, or press and hold on a
 * phone). Before, up to twelve buttons in four rows; on a phone most were off the edge. While it
 * still has its preset's name (or shares one), a row of places names it where it goes (D93).
 */
export function SelectionBar(p: Props) {
  const n = p.node;
  return (
    <section className="selbar" aria-label={`Selected ${n.id}`}>
      <div className="selbar-head">
        <span className={`badge tone-${toneOf(n)}`}>{n.id}</span>
        <button type="button" className="selbar-name" onClick={p.onRename} title="Rename (F2)" aria-label={`Rename ${n.label || n.id}`}>
          {n.label || <em>(no name)</em>}
        </button>
        {p.onDetails && (
          <button type="button" className="selbar-details" aria-expanded={!!p.detailsOpen} onClick={p.onDetails}>
            Details
          </button>
        )}
        <button type="button" className="selbar-close" onClick={p.onClose} aria-label="Deselect">
          ✕
        </button>
      </div>
      {p.note && <div className="selbar-note">{p.note}</div>}
      {p.places && p.places.length > 0 && p.onPlace && (
        <div className="selbar-places" role="group" aria-label={`Where ${n.id} goes`}>
          <span className="selbar-places-q">Where?</span>
          {p.places.map((c) => (
            <button key={c.place} type="button" onClick={() => p.onPlace!(c.name)} title={`Rename to “${c.name}”`}>
              {c.place}
            </button>
          ))}
          <button type="button" onClick={p.onRename}>
            Other…
          </button>
        </div>
      )}
      {p.alert}
      <div className="selbar-actions">
        <button type="button" className="primary" onClick={p.onPlugIn} title="Plug something into it (Tab)">
          + Plug in
        </button>
        {p.lead && (
          <button type="button" onClick={p.lead.run} title={p.lead.hint ? `${p.lead.label} (${p.lead.hint})` : undefined}>
            {p.lead.label}
          </button>
        )}
        <button
          type="button"
          className="selbar-more"
          aria-label={`More for ${n.id}`}
          aria-haspopup="menu"
          title="Everything you can do with it (or right-click it)"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            p.onMore({ x: r.left, y: r.bottom + 4 });
          }}
        >
          ⋯
        </button>
      </div>
    </section>
  );
}

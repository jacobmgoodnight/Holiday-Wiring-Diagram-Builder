import { quantitySuffix } from '../export/installSteps';
import { useState } from 'react';
import { binsOf, itemsInBin, nextBinName, whereIs } from '../export/bins';
import type { NodePatch } from '../model/actions';
import type { Display } from '../model/types';

interface Props {
  display: Display;
  onPatch: (id: string, patch: NodePatch) => void;
  /** The same change to several items, as one step you can undo. */
  onPatchMany: (ids: string[], patch: NodePatch) => void;
  onPrintBins: () => void;
  onShow: (id: string) => void;
}

/** Choose a bin, or type a new one. */
function BinPicker({ display, label, onPick }: { display: Display; label: string; onPick: (bin: string) => void }) {
  const [typing, setTyping] = useState(false);
  const bins = binsOf(display).bins;
  if (typing)
    return (
      <form
        className="bin-new"
        onSubmit={(e) => {
          e.preventDefault();
          const v = (new FormData(e.currentTarget).get('bin') as string).trim();
          if (v) onPick(v);
          setTyping(false);
        }}
      >
        <input name="bin" aria-label={`New bin for ${label}`} defaultValue={nextBinName(display)} autoFocus onFocus={(e) => e.currentTarget.select()} />
        <button type="submit" className="primary">
          OK
        </button>
        <button type="button" onClick={() => setTyping(false)}>
          Cancel
        </button>
      </form>
    );
  return (
    <select
      className="bin-pick"
      aria-label={label}
      value=""
      onChange={(e) => {
        if (e.target.value === '\u0000new') setTyping(true);
        else if (e.target.value) onPick(e.target.value);
      }}
    >
      <option value="" disabled>
        Put in…
      </option>
      {bins.map((b) => (
        <option key={b.name} value={b.name}>
          {b.name}
        </option>
      ))}
      <option value={'\u0000new'}>New bin…</option>
    </select>
  );
}

function BinTitle({ name, onRename }: { name: string; onRename: (to: string) => void }) {
  const [editing, setEditing] = useState(false);
  if (!editing)
    return (
      <span className="bin-title">
        📦 {name}
        <button type="button" className="link-btn" onClick={() => setEditing(true)} aria-label={`Rename ${name}`}>
          Rename
        </button>
      </span>
    );
  return (
    <input
      className="bin-rename"
      aria-label={`New name for ${name}`}
      defaultValue={name}
      autoFocus
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && v !== name) onRename(v);
        setEditing(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setEditing(false);
      }}
    />
  );
}

/**
 * Pack: what goes in each storage bin, with boxes to tick as it is packed, a search for
 * "where is it?", and a quick way to give everything a bin. Bins are the items' storage spots.
 */
export function PackView({ display, onPatch, onPatchMany, onPrintBins, onShow }: Props) {
  const [query, setQuery] = useState('');
  const { bins, loose } = binsOf(display);
  const found = whereIs(display, query);
  const total = bins.reduce((n, b) => n + b.items.length, 0) + loose.length;
  const packed = bins.reduce((n, b) => n + b.packed, 0) + loose.filter((id) => display.nodes[id].packed).length;

  const row = (id: string, inBin?: string) => {
    const n = display.nodes[id];
    return (
      <li key={id} className={`${n.packed ? 'done' : ''}${n.fix ? ' fix' : ''}`}>
        <div className="it-main">
          <label className="it-step">
            <input type="checkbox" checked={!!n.packed} onChange={(e) => onPatch(id, { packed: e.target.checked || undefined })} aria-label={`${id} ${n.label}${quantitySuffix(n)}: packed`} />
            <span>
              <b className="dn-id">{id}</b> {n.label}{quantitySuffix(n)}
              {n.location ? <span className="muted"> · {n.location}</span> : null}
              {n.fix ? <span className="it-fix-tag"> 🔧 {n.fix}</span> : null}
            </span>
          </label>
        </div>
        <BinPicker display={display} label={inBin ? `Move ${id} to another bin` : `Bin for ${id}`} onPick={(bin) => onPatch(id, { storage: bin })} />
        <button type="button" className="it-show" onClick={() => onShow(id)} aria-label={`Show ${id}`}>
          ⌖
        </button>
      </li>
    );
  };

  return (
    <div className="pack">
      <label className="pack-find">
        <span className="sr-only">Where is…</span>
        <input type="search" aria-label="Where is" placeholder="🔍 Where is… (ID, name, place)" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {query.trim() && (
        <ul className="pack-found" aria-label="Where it is">
          {found.length ? (
            found.map((f) => (
              <li key={f.id}>
                <b className="dn-id">{f.id}</b> {display.nodes[f.id].label} → {f.bin ? <b>📦 {f.bin}</b> : <span className="muted">no bin yet</span>}
              </li>
            ))
          ) : (
            <li className="muted">Nothing matches.</li>
          )}
        </ul>
      )}
      <div className="it-tools">
        <span className="it-total" role="status">
          {bins.length} bin{bins.length === 1 ? '' : 's'} · {packed} of {total} packed
        </span>
        <button type="button" onClick={onPrintBins} disabled={!bins.length}>
          🖨 Bin labels
        </button>
      </div>

      {loose.length > 0 && (
        <section className="bin-card loose" aria-label="No bin yet">
          <h3>
            <span>No bin yet</span>
            <span className="bin-all">
              Put all {loose.length} in <BinPicker display={display} label="Bin for everything with no bin" onPick={(bin) => onPatchMany(loose, { storage: bin })} />
            </span>
          </h3>
          <ul className="it-steps">{loose.map((id) => row(id))}</ul>
        </section>
      )}
      {bins.map((b) => (
        <section key={b.name} className="bin-card" aria-label={b.name}>
          <h3>
            <BinTitle name={b.name} onRename={(to) => onPatchMany(itemsInBin(display, b.name), { storage: to })} />
            <span className="cl-count">
              {b.packed}/{b.items.length} packed
            </span>
          </h3>
          <ul className="it-steps">{b.items.map((id) => row(id, b.name))}</ul>
        </section>
      ))}
      {!total && <p className="muted">Nothing to pack yet.</p>}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { Change } from '../model/season';
import { words } from '../store/backend';
import type { Snapshot } from '../store/types';
import { Sheet } from './Sheet';

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const REASON: Record<Snapshot['reason'], string> = { auto: 'Automatic', manual: 'Saved by you', 'before-restore': 'Before a restore', sync: 'Edited in two places: the other version' };

export function RestoreDialog(props: {
  load: () => Promise<Snapshot[]>;
  onSaveNow: () => Promise<void>;
  onRestore: (s: Snapshot) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<Snapshot[] | null>(null);
  const refresh = () => void props.load().then(setList);
  useEffect(refresh, []);
  return (
    <Sheet title="Restore points" onClose={props.onClose}>
      <p className="muted small">{words().restoreNote}</p>
      <button type="button" className="primary" onClick={() => void props.onSaveNow().then(refresh)}>
        Save a restore point now
      </button>
      {list === null ? (
        <p className="muted">Loading…</p>
      ) : list.length === 0 ? (
        <p className="muted">No restore points yet.</p>
      ) : (
        <ul className="snap-list">
          {list.map((s) => (
            <li key={s.ref ?? s.id}>
              <div>
                <strong>{when(s.at)}</strong>
                <span className="muted small">
                  {' '}
                  · {REASON[s.reason]} · {s.title} · {s.itemCount} items
                </span>
              </div>
              <button type="button" onClick={() => props.onRestore(s)}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** Naming a plan: renaming it (⋯ menu), or right after New ("Later" keeps the default). */
/** A name to type: a plan's, or an item's (D87). Opens with the name selected, so typing replaces it. */
export function NameDialog(props: {
  heading: string;
  current: string;
  fresh?: boolean;
  /** What the field is called for screen readers and tests. */
  label?: string;
  /** Examples under the field. */
  hint?: string;
  /** Names by where it goes (D93), one tap fills the field: "Garage" → "Garage C9". */
  suggestions?: { place: string; name: string }[];
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(props.current);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet title={props.heading} onClose={props.onClose} focus={input}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) props.onSave(name.trim());
        }}
      >
        <label className="field wide">
          <span>Name</span>
          <input ref={input} aria-label={props.label ?? 'Plan name'} value={name} maxLength={80} enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
        </label>
        {props.suggestions && props.suggestions.length > 0 && (
          <div className="name-places" role="group" aria-label="Where it goes">
            {props.suggestions.map((c) => (
              <button key={c.place} type="button" aria-pressed={name === c.name} onClick={() => setName(c.name)}>
                {c.place}
              </button>
            ))}
          </div>
        )}
        <p className="small muted">{props.hint ?? 'For example “Front yard 2026”, “Christmas 2026” or “Halloween backyard”.'}</p>
        <div className="row">
          <button type="submit" className="primary" disabled={!name.trim()}>
            Save
          </button>
          <button type="button" onClick={props.onClose}>
            {props.fresh ? 'Later' : 'Cancel'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export function CopyDialog(props: { from: string; suggested: string; onCopy: (title: string) => void; onClose: () => void }) {
  const [title, setTitle] = useState(props.suggested);
  return (
    <Sheet title="Copy for next year" onClose={props.onClose}>
      <p className="small">
        Makes a new plan from <strong>{props.from}</strong>, wired the same way, with the same numbers on every label.
      </p>
      {/* One dense paragraph before (D106). */}
      <ul className="small copy-notes">
        <li>
          Every item goes back to <em>planned</em>; “new” and “packed” are cleared.
        </li>
        <li>Notes and storage spots are kept.</li>
        <li>Retired items stay (grey), so nothing is rewired for you.</li>
        <li>Items you add to the copy are marked new.</li>
        <li>The original is not changed.</li>
      </ul>
      <label className="field wide">
        <span>Name</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="primary" disabled={!title.trim()} onClick={() => props.onCopy(title.trim())}>
          Make the copy
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Paste a copied plan by hand (D83), when the browser won't hand over the clipboard (no
 * permission, or Safari's Paste button was dismissed): press and hold in the box, Paste.
 */
export function PasteDialog(props: { onPaste: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet title="Paste a copied plan" onClose={props.onClose}>
      <p className="small">
        First, in the other app: open the plan, then ⋯ → <strong>Copy plan to paste elsewhere</strong>. Then press and hold in
        the box below and tap <strong>Paste</strong>. The plan comes in as a new plan, with its photos; nothing already{' '}
        {words().where} is changed.
      </p>
      <label className="field wide">
        <span>Copied plan</span>
        <textarea className="paste-box" rows={4} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
      </label>
      <div className="row">
        <button type="button" className="primary" disabled={!text.trim()} onClick={() => props.onPaste(text)}>
          Add the plan
        </button>
      </div>
    </Sheet>
  );
}

const KIND_TITLE: Record<Change['kind'], string> = { added: 'Added', moved: 'Plugged in somewhere else', renamed: 'Renamed', removed: 'Removed' };

export function ChangesDialog(props: { source: string | null; changes: Change[] | null; onShow: (id: string) => void; onClose: () => void }) {
  const { source, changes } = props;
  return (
    <Sheet title={source ? `Changes since ${source}` : 'Changes'} onClose={props.onClose}>
      {changes === null ? (
        <p className="muted">The display this was copied from is no longer {words().where}.</p>
      ) : changes.length === 0 ? (
        <p className="muted">No changes yet: same items, same sockets.</p>
      ) : (
        (['added', 'moved', 'renamed', 'removed'] as const).map((k) => {
          const items = changes.filter((c) => c.kind === k);
          if (!items.length) return null;
          return (
            <section key={k}>
              <h3>
                {KIND_TITLE[k]} ({items.length})
              </h3>
              <ul className="change-list">
                {items.map((c) => (
                  <li key={`${k}-${c.id}`}>
                    {k === 'removed' ? (
                      <b className="dn-id">{c.id}</b>
                    ) : (
                      <button type="button" className="link" onClick={() => props.onShow(c.id)}>
                        {c.id}
                      </button>
                    )}{' '}
                    {k === 'renamed' ? (
                      <>
                        {c.from} → {c.to}
                      </>
                    ) : (
                      <>
                        {c.label}
                        <span className="muted small">
                          {k === 'added' && ` · into ${c.to}`}
                          {k === 'moved' && ` · ${c.from} → ${c.to}`}
                          {k === 'removed' && ` · was in ${c.from}`}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </Sheet>
  );
}

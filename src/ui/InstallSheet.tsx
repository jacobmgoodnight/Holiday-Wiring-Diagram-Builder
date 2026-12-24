import { useEffect, useMemo, useState } from 'react';
import { binsOf } from '../export/bins';
import { installSteps, quantitySuffix, takedownSteps } from '../export/installSteps';
import { takeoff } from '../export/takeoff';
import type { Display, PhotoView, SheetInfo } from '../model/types';
import { renderPicture } from '../photo/Picture';
import { features, getPhoto, sheetDefaults, type SheetDefaults } from '../store/backend';
import { readNightLevel } from '../browser/night';
import { placeChoices, sameNames } from '../export/placeNames';
import { PlanDiagrams } from './PlanDiagrams';
import { tieKeyText, tiesFor, tieReview, tieSupplies } from '../export/ties';
import { TieDots } from './TieDots';
import { fieldSize, StepTree } from './StepTree';

interface Props {
  display: Display;
  /** Object URLs of the photos, by photo id (loaded by the app). */
  photoUrls: Record<string, string>;
  /** Start with one photo (opened from that photo). */
  initialViewId?: string;
  onClose: () => void;
  /** Change the sheet's own fields (who and where, notes, the lit-up photo). Absent: read only. */
  onSheet?: (patch: Partial<SheetInfo>) => void;
  /** Add or replace the photo of it lit up (the host's photo storage). */
  onSheetPhoto?: (file: File) => void;
  /** Rename an item (things that share a name, D93). Absent: the sheet only says so. */
  onRename?: (id: string, label: string) => void;
}

const OPTS_KEY = 'wiring-sketchpad.installSheet';
/** Rows of steps that fit on one tote page, beside the pictures or across the page (measured from printed PDFs). */
const STEPS_PER_SHEET = 18;
const TOTE_ROWS = { pictures: 14, plain: 34 };
interface SheetOpts {
  /** One sideways page for the side of the tote, or the full pages (with what to buy). */
  layout: 'tote' | 'full';
  /**
   * The tote page on one page (the steps shrink to fit), or more: a cover page with the
   * photos and notes, then the steps in bigger print on the pages after it.
   */
  pages: 'one' | 'more';
  picture: boolean;
  /** Your own photo of it lit up, when the plan has one. */
  lit: boolean;
  notes: boolean;
  /** What is in which bin (tote page). */
  bins: boolean;
  steps: boolean;
  buy: boolean;
  diagram: boolean;
}
const DEFAULTS: SheetOpts = { layout: 'tote', pages: 'one', picture: true, lit: true, notes: true, bins: true, steps: true, buy: true, diagram: false };
function readOpts(): SheetOpts {
  try {
    // Takedown order applies only to this print session.
    const { takedown: _gone, ...saved } = JSON.parse(localStorage.getItem(OPTS_KEY) ?? '{}') as Partial<SheetOpts> & { takedown?: boolean };
    return { ...DEFAULTS, ...saved };
  } catch {
    return DEFAULTS;
  }
}

/**
 * Install sheet: the photo with numbered items, the plug-in order as numbered steps with
 * boxes to tick, and what to buy. Prints on plain paper or saves as a PDF (the browser's
 * print dialog). Everything in the plan, or one photo.
 *
 * By default it is one sideways page for the side of the tote (D91): the plan's name big, who
 * and where, your own photo of it lit up and the photo with numbers, the steps as a tree outlet
 * by outlet (names first, codes small), notes, and what is in which bin. "Full pages" is the
 * longer sheet with what to buy and the plan diagram.
 */
export function InstallSheet({ display, photoUrls, initialViewId, onClose, onSheet, onSheetPhoto, onRename }: Props) {
  const views = display.views ?? [];
  const [scope, setScope] = useState(views.some((v) => v.id === initialViewId) ? initialViewId! : '');
  const view = views.find((v) => v.id === scope);
  const [opts, setOpts] = useState(readOpts);
  const set = (patch: Partial<SheetOpts>) =>
    setOpts((o) => {
      const next = { ...o, ...patch };
      try {
        localStorage.setItem(OPTS_KEY, JSON.stringify(next));
      } catch {
        // private mode: this visit only
      }
      return next;
    });
  // Default remains the reusable install sheet. Reverse the numbers and the photo together.
  const [down, setDown] = useState(false);
  const steps = useMemo(() => (down ? takedownSteps : installSteps)(display, { viewId: scope || undefined }), [display, scope, down]);
  const supplies = useMemo(() => tieSupplies(display, steps.map(s => s.id)), [display, steps]);
  const review = tieReview(display,steps.map(s=>s.id));
  const repairs = steps.filter(s => display.nodes[s.id]?.fix);
  const shown = view ? [view] : views;
  const shopping = useMemo(() => takeoff(display, { viewId: scope || undefined }), [display, scope]);
  const bins = useMemo(() => (features().bins ? binsOf(display, { viewId: scope || undefined }).bins : []), [display, scope]);
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const tote = opts.layout === 'tote';
  const sheet = display.sheet ?? {};
  const litUrl = sheet.photo ? photoUrls[sheet.photo.photoId] : undefined;
  const canLit = !!features().sheetPhoto && !!onSheetPhoto;
  // What the host knows about the house (the CRM: whose it is, its notes, the finished lights), D94.
  const [house, setHouse] = useState<SheetDefaults>({});
  useEffect(() => {
    let live = true;
    void sheetDefaults().then((h) => live && setHouse(h));
    return () => {
      live = false;
    };
  }, []);
  const houseUrl = usePhotoUrl(sheet.photo ? undefined : house.photo?.photoId);
  const who = sheet.who?.trim() || house.who?.trim() || '';
  const houseNotes = (house.notes ?? []).filter((n) => n.text.trim());
  // The lit-up picture: your own photo, else the host's photo of the finished lights, else the
  // night preview of the photo with the most lights on it (D94).
  const nightView = useMemo(() => litView(display, view), [display, view]);
  const lit: { kind: 'own' | 'house' | 'night'; url?: string; label: string } | undefined = sheet.photo
    ? { kind: 'own', url: litUrl, label: 'Your photo lit up' }
    : house.photo
      ? { kind: 'house', url: houseUrl, label: house.photo.label }
      : nightView
        ? { kind: 'night', label: 'Night preview' }
        : undefined;
  const tieKey = tieKeyText(display.marks);
  const parts: [keyof SheetOpts, string][] = [
    ...(lit ? [['lit', lit.kind === 'night' ? 'Night preview (lit up)' : lit.label] as [keyof SheetOpts, string]] : []),
    ['picture', 'Photo with numbers'],
    ['steps', down ? 'Takedown steps' : 'Plug-in steps'],
    ['notes', 'Notes'],
    ...(tote ? (bins.length ? [['bins', 'What is in which bin'] as [keyof SheetOpts, string]] : []) : ([['buy', 'What to buy'], ['diagram', 'Plan diagram']] as [keyof SheetOpts, string][])),
  ];

  const hasPictures = (opts.lit && !!lit) || (opts.picture && shown.length > 0);
  const [compact, setCompact] = useState(false);
  // About how many rows of steps one sideways page holds (outlet headings count as rows).
  const rows = steps.length + new Set(steps.map((s) => s.group)).size;
  const dense = opts.steps && (rows > (hasPictures ? TOTE_ROWS.pictures : TOTE_ROWS.plain) || (hasPictures && shown.length > 1));
  const more = tote && (opts.pages === 'more' || (dense && !compact));
  const crowded = tote && !more && dense;
  const pageCount = Math.ceil(steps.length / STEPS_PER_SHEET);
  const outletCount = new Set(steps.filter((s) => display.nodes[s.group]?.kind === 'outlet').map((s) => s.group)).size;
  // Names shared by two or more things make names-first steps hard to tell apart (D93).
  const dupes = useMemo(() => sameNames(display, steps.map((s) => s.id)), [display, steps]);
  /** The items being named, fixed while the list is open so a row doesn't vanish once renamed. */
  const [naming, setNaming] = useState<string[] | null>(null);
  const pictures = (
    <>
      {opts.picture &&
        shown.map((v) => <InstallPicture key={v.id} display={display} view={v} photoUrl={photoUrls[v.photoId]} steps={steps} ties />)}
      {opts.lit && lit?.kind === 'night' && nightView && <NightPicture display={display} view={nightView} photoUrl={photoUrls[nightView.photoId]} />}
      {opts.lit && lit && lit.kind !== 'night' && (
        <figure className="install-figure lit">
          {lit.url ? <img src={lit.url} alt={`${display.title} lit up`} /> : <div className="picture-wait">Getting the photo…</div>}
          {lit.kind === 'house' && <figcaption>{lit.label}</figcaption>}
        </figure>
      )}
    </>
  );
  const hasNotes = !!sheet.notes?.trim() || houseNotes.length > 0;
  const notes = opts.notes && (hasNotes || tote) && (
    <section className={`install-notes${hasNotes ? '' : ' blank'}`} aria-label="Notes">
      <h2>Notes</h2>
      {sheet.notes?.trim() && <p>{sheet.notes.trim()}</p>}
      {houseNotes.map((n) => (
        <p key={n.label}>
          <b>{n.label}:</b> {n.text.trim()}
        </p>
      ))}
      {!hasNotes && <div className="write-lines" aria-hidden="true" />}
    </section>
  );

  return (
    <div className="labels-page install-page" role="dialog" aria-modal="true" aria-label="Install sheet">
      {/* The tote page prints sideways; the full pages keep the printer's way round. */}
      {tote && <style>{'@media print { @page { size: landscape; margin: 0.35in; } }'}</style>}
      <div className="labels-controls no-print">
        <div className="labels-head">
          <span className="labels-title">
            <strong>Install sheet</strong>
            <span className="labels-plan">{display.title}</span>
          </span>
          <button type="button" onClick={onClose} aria-label="Close install sheet">
            ✕
          </button>
        </div>
        <div className="labels-opts">
          <div className="seg" role="group" aria-label="Sheet layout">
            <button type="button" aria-pressed={tote} className={tote ? 'on' : ''} onClick={() => set({ layout: 'tote' })}>
              Tote page
            </button>
            <button type="button" aria-pressed={!tote} className={!tote ? 'on' : ''} onClick={() => set({ layout: 'full' })}>
              Full pages
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={down} onChange={e => setDown(e.target.checked)} />
            Takedown order
          </label>
          {views.length > 0 && (
            <label className="field">
              <span>For</span>
              <select aria-label="Which photo" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="">Everything in the plan</option>
                {views.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tote && (
            <div className="seg" role="group" aria-label="Tote pages">
              <button type="button" aria-pressed={!more} className={!more ? 'on' : ''} onClick={() => { setCompact(true); set({ pages: 'one' }); }}>
                One page
              </button>
              <button type="button" aria-pressed={more} className={more ? 'on' : ''} onClick={() => { setCompact(false); set({ pages: 'more' }); }}>
                More pages
              </button>
            </div>
          )}
        </div>
        {onSheet && <SheetFields sheet={sheet} house={house} lit={lit?.kind} litUrl={litUrl} onSheet={onSheet} onSheetPhoto={canLit ? onSheetPhoto : undefined} />}
        <fieldset className="sheet-parts">
          <legend>Include</legend>
          {parts.map(([k, label]) => (
            <label key={k} className="check">
              <input type="checkbox" checked={!!opts[k]} onChange={(e) => set({ [k]: e.target.checked })} />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="labels-actions">
          <button type="button" className="primary" onClick={() => window.print()}>
            🖨 Print or save as PDF
          </button>
          <span className="muted small">
            {tote
              ? more
                ? 'Prints sideways: the photos and notes on the first page, for the side of the tote; the steps after it, in bigger print. '
                : 'Check the landscape preview before taping the sheet to the tote. '
              : ''}
            Numbers on the photo match the steps. Tick the boxes as you go.
          </span>
        </div>
        {crowded && (
          <p className="sheet-hint" role="note">
            A long plan ({steps.length} steps): it may not fit on one page, and the print gets small. <b>More pages</b> puts the photos and notes on the first page and the steps after it, bigger.{' '}
            <button type="button" onClick={() => { setCompact(false); set({ pages: 'more' }); }}>
              Use more pages
            </button>
          </p>
        )}
        {(dupes.length > 0 || naming) && (
          <div className="sheet-hint same-names" role="note" aria-label="Same names">
            {dupes.length > 0 ? (
              <p>
                {dupes.reduce((k, g) => k + g.ids.length, 0)} things share a name ({dupes
                  .slice(0, 3)
                  .map((g) => `“${g.name}” ×${g.ids.length}`)
                  .join(', ')}
                {dupes.length > 3 ? '…' : ''}): the steps are easier to follow with a place in each name.{' '}
                {onRename && !naming && (
                  <button type="button" onClick={() => setNaming(dupes.flatMap((g) => g.ids))}>
                    Name them
                  </button>
                )}
              </p>
            ) : (
              <p>✓ Every name is different now.</p>
            )}
            {naming && onRename && <NameList display={display} ids={naming} onRename={onRename} onDone={() => setNaming(null)} />}
          </div>
        )}
      </div>

      <article className={`install-doc${tote ? ' tote' : ''}${more ? ' more' : ''}`}>
        <header className="install-title">
          <div>
            <h1>
              {display.title}
              {view ? ` · ${view.name}` : ''}
            </h1>
            {who && <p className="install-who">{who}</p>}
          </div>
          <span>
            {down ? 'Takedown sheet' : 'Install sheet'} · {today}
          </span>
          {tieKey && <span className="install-tiekey">Zip ties: {tieKey}</span>}
          <div className="field-strip" aria-label="Field supplies">
            <b>{down ? 'Take down' : 'Install'} · {steps.length} {steps.length === 1 ? 'step' : 'steps'}</b>
            {supplies.colors.length > 0 && <strong>Bring ties</strong>}
            {supplies.colors.map(c => <span key={c.color}><i style={{backgroundColor:c.hex}} />{c.count} {c.name.toLowerCase()}</span>)}
            {supplies.colors.length > 0 && <span>Mark plugs and both ends of cords</span>}
            {supplies.missing > 0 && <strong>{supplies.missing} without a tie color</strong>}
            {steps.some(s => s.loose) && <strong>Check loose items</strong>}
            {repairs.length > 0 && <strong>Repair · {repairs.map(s => s.id).join(', ')}</strong>}
          </div>
          {review.missing.length > 0 && <div className="field-review">Assign colors · {review.missing.join(', ')}</div>}
          {review.shared.length > 0 && <div className="field-review">Label the plugs by ID when ties match.</div>}
          {opts.picture && shown.length > 0 && <div className="field-review">Numbers show {down ? 'removal' : 'install'} order. Arrows point away from the plug.</div>}
        </header>

        {more ? (
          <>
            <div className={`tote-cover${opts.picture && shown.length === 1 ? ' single-map' : ''}`}>
              {pictures}
              {notes}
              {opts.bins && bins.length > 0 && <BinList display={display} bins={bins} />}
            </div>
            {opts.steps && steps.length > 0 && (
              <p className="tote-next">
                {down ? 'Take down' : 'Plug in'}: {steps.length} step{steps.length === 1 ? '' : 's'}
                {outletCount ? ` from ${outletCount} outlet${outletCount === 1 ? '' : 's'}` : ''}, starting on the next page.
              </p>
            )}
            {opts.steps && (
              <div className="tote-steps-pages">
                {Array.from({length:pageCount}, (_,i) => (
                  <div className="tote-sequence" key={i}>
                    <p className="tote-running">
                      {display.title} · {down ? 'Takedown' : 'Install'} · {steps.length} steps · Sheet {i+1} of {pageCount}
                      {view ? ` · ${view.name}` : ''}
                      {who ? ` · ${who}` : ''}
                    </p>
                    <StepTree display={display} steps={steps.slice(i*STEPS_PER_SHEET,(i+1)*STEPS_PER_SHEET)} takedown={down} />
                  </div>
                ))}
              </div>
            )}
          </>
        ) : tote ? (
          <div className={`tote-body${hasPictures ? '' : ' no-pictures'}${steps.length > 24 ? ' many' : ''}`}>
            <div className="tote-side">
              {pictures}
              {notes}
              {opts.bins && bins.length > 0 && <BinList display={display} bins={bins} />}
            </div>
            {opts.steps && <StepTree display={display} steps={steps} takedown={down} />}
          </div>
        ) : (
          <>
            {pictures}

            {opts.steps && (
              <section className="install-steps" aria-label="Steps">
                <h2>{down ? 'Take down, in this order' : 'Plug in, in this order'}</h2>
                {steps.length ? (
                  <ol>
                    {steps.map((s) => (
                      <li key={s.id} className={s.done ? 'done' : ''}>
                        <span className="box" aria-hidden="true">
                          {s.done ? '☑' : '☐'}
                        </span>
                        <b className="num">{s.n}.</b> <TieDots ties={tiesFor(display, s.id)} trailing />
                        {s.text} {fieldSize(display,s.id)}
                        {!down && display.nodes[s.id]?.storage && <b> · From {display.nodes[s.id].storage}</b>}
                        {display.nodes[s.id]?.fix && <strong> · Repair: {display.nodes[s.id].fix}</strong>}
                        {s.done && <span className="sr-only"> (done)</span>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted">Nothing to install yet.</p>
                )}
              </section>
            )}

            {notes}

            {opts.diagram && (
              <section className="install-diagram" aria-label="Plan diagram">
                <h2>Plan diagram</h2>
                <PlanDiagrams display={display} viewId={scope || undefined} />
              </section>
            )}

            {opts.buy && shopping.length > 0 && (
              <section className="install-shopping" aria-label="What to buy">
                <h2>What to buy</h2>
                {shopping.map((s) => (
                  <div key={s.title} className="install-shop-group">
                    <h3>{s.title}</h3>
                    <ul>
                      {s.lines.map((l) => (
                        <li key={l.item}>
                          <b>{l.qty}</b> {l.item}
                          {l.detail ? ` (${l.detail})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
        <div className="walk-off"><strong>{display.title} · {down ? 'Takedown' : 'Install'} · </strong>{down ? '☐ Walk the property   ☐ Check totes and loose gear   ☐ Log repairs' : '☐ Check each run   ☐ Test timers   ☐ Save the finished photo'}</div>
      </article>
    </div>
  );
}

/** Things that share a name, each with its name to change and places to tap (D93). */
function NameList({ display, ids, onRename, onDone }: { display: Display; ids: string[]; onRename: (id: string, label: string) => void; onDone: () => void }) {
  return (
    <div className="name-list">
      <ul>
        {ids.map((id) => {
          const n = display.nodes[id];
          if (!n) return null;
          const save = (value: string) => value.trim() && value.trim() !== n.label && onRename(id, value.trim());
          return (
            <li key={id}>
              <span className="code">{id}</span>
              <input
                key={`${id}:${n.label}`}
                defaultValue={n.label}
                aria-label={`Name of ${id}`}
                maxLength={80}
                onBlur={(e) => save(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              <span className="name-places" role="group" aria-label={`Where ${id} goes`}>
                {placeChoices(display, n).map((c) => (
                  <button key={c.place} type="button" onClick={() => onRename(id, c.name)}>
                    {c.place}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

/** Who and where, notes, and the photo of it lit up: typed here, kept with the plan. */
function SheetFields({
  sheet,
  house,
  lit,
  litUrl,
  onSheet,
  onSheetPhoto,
}: {
  sheet: SheetInfo;
  house: SheetDefaults;
  /** Where the lit-up picture comes from now. */
  lit?: 'own' | 'house' | 'night';
  litUrl?: string;
  onSheet: (patch: Partial<SheetInfo>) => void;
  onSheetPhoto?: (file: File) => void;
}) {
  const houseNotes = (house.notes ?? []).filter((n) => n.text.trim());
  // Saved when you leave the box (one undo step), not on every key.
  const save = (k: 'who' | 'notes', value: string) => {
    if (value.trim() !== (sheet[k] ?? '').trim()) onSheet({ [k]: value.trim() || undefined });
  };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onSheetPhoto?.(file);
  };
  return (
    <fieldset className="sheet-fields">
      <legend>On the sheet</legend>
      <label className="field">
        <span>Who and where</span>
        <input
          key={`who:${sheet.who ?? ''}`}
          defaultValue={sheet.who ?? ''}
          placeholder={house.who?.trim() || 'Smith house · 12 Example St'}
          aria-label="Who and where"
          onBlur={(e) => save('who', e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </label>
      <label className="field">
        <span>Notes</span>
        <textarea
          key={`notes:${sheet.notes ?? ''}`}
          defaultValue={sheet.notes ?? ''}
          rows={3}
          placeholder="Gate code, which outlet is GFCI, where the timer is…"
          aria-label="Notes for the sheet"
          onBlur={(e) => save('notes', e.target.value)}
        />
      </label>
      {(houseNotes.length > 0 || (house.who && !sheet.who?.trim())) && (
        <p className="small muted sheet-house" data-testid="sheet-house">
          From the house{house.where ? ` (change them ${house.where})` : ''}: {[...(house.who && !sheet.who?.trim() ? [house.who.trim()] : []), ...houseNotes.map((n) => `${n.label}: ${n.text.trim()}`)].join(' · ')}
        </p>
      )}
      {onSheetPhoto && (
        <div className="sheet-photo">
          {sheet.photo && litUrl && <img src={litUrl} alt="Your photo lit up" />}
          <label className="button">
            {sheet.photo ? 'Replace photo' : '📷 Add a photo of it lit up'}
            <input type="file" accept="image/*" className="sr-only" aria-label={sheet.photo ? 'Replace the photo of it lit up' : 'Add a photo of it lit up'} onChange={pick} />
          </label>
          {sheet.photo && (
            <button type="button" onClick={() => onSheet({ photo: undefined })}>
              Remove photo
            </button>
          )}
          {!sheet.photo && lit && (
            <span className="small muted">{lit === 'house' ? 'Until you add one, the sheet uses the photo of the finished lights.' : 'Until you add one, the sheet shows the night preview.'}</span>
          )}
        </div>
      )}
    </fieldset>
  );
}

/** What is in which bin, by name. */
function BinList({ display, bins }: { display: Display; bins: { name: string; items: string[] }[] }) {
  return (
    <section className="install-bins" aria-label="What is in which bin">
      <h2>In the bins</h2>
      <ul>
        {bins.map((b) => (
          <li key={b.name}>
            <b>{b.name}:</b> {b.items.map((id) => display.nodes[id] ? (display.nodes[id].label.trim() || id) + quantitySuffix(display.nodes[id]) : id).join(', ')}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One photo with numbered badges for the items on it (numbers follow the steps). */
function InstallPicture({ display, view, photoUrl, steps, ties }: { display: Display; view: PhotoView; photoUrl?: string; steps: ReturnType<typeof installSteps>; ties: boolean }) {
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState('');
  useEffect(() => {
    setUrl(undefined);
    setError('');
    if (!photoUrl) return;
    let live = true;
    let made: string | undefined;
    const numbers: Record<string, number> = {};
    // Automatically inserted cords have no placement. The renderer positions them on their cable.
    for (const s of steps) numbers[s.id] = s.n;
    // Regenerate on a direction change so the photo and step order agree.
    renderPicture(display, view, photoUrl, { night: false, items: true, cables: true, numbers, ties, only: [...Object.keys(numbers), ...steps.map(s=>s.group)] })
      .then((blob) => {
        if (!live) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [display, view, photoUrl, steps, ties]);
  return (
    <figure className="install-figure">
      {url ? <img src={url} alt={`${view.name} with numbered items`} /> : <div className="picture-wait">{error || 'Making the picture…'}</div>}
      <figcaption>{view.name}</figcaption>
    </figure>
  );
}

/** The photo for the night preview: the one shown, else the one with the most lights on it. */
function litView(display: Display, view: PhotoView | undefined): PhotoView | undefined {
  const lights = (v: PhotoView) => Object.values(display.nodes).filter((n) => !n.retired && n.kind === 'load' && n.placements?.[v.id]).length;
  if (view) return lights(view) ? view : undefined;
  let best: PhotoView | undefined;
  for (const v of display.views ?? []) if (lights(v) && (!best || lights(v) > lights(best))) best = v;
  return best;
}

/** A host photo (the CRM's) as an object URL, while it is wanted. */
function usePhotoUrl(photoId: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    setUrl(undefined);
    if (!photoId) return;
    let live = true;
    let made: string | undefined;
    getPhoto(photoId)
      .then((p) => {
        if (!live || !p) return;
        made = URL.createObjectURL(p.blob);
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [photoId]);
  return url;
}

/** The plan's own night preview: the photo darkened, every bulb glowing, no tags or cables (D94). */
function NightPicture({ display, view, photoUrl }: { display: Display; view: PhotoView; photoUrl?: string }) {
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!photoUrl) return;
    let live = true;
    let made: string | undefined;
    renderPicture(display, view, photoUrl, { night: true, level: readNightLevel(), items: false, cables: false })
      .then((blob) => {
        if (!live) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [display, view, photoUrl]);
  return (
    <figure className="install-figure lit night">
      {url ? <img src={url} alt={`${display.title}: night preview`} /> : <div className="picture-wait">{error || 'Making the night preview…'}</div>}
      <figcaption>Night preview</figcaption>
    </figure>
  );
}

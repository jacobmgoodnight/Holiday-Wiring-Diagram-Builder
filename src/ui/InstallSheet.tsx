import { useEffect, useMemo, useState } from 'react';
import { binsOf } from '../export/bins';
import { type InstallStep, installSteps, takedownSteps } from '../export/installSteps';
import { takeoff } from '../export/takeoff';
import type { Display, PhotoView, SheetInfo } from '../model/types';
import { renderPicture } from '../photo/Picture';
import { features } from '../store/backend';
import { PlanDiagrams } from './PlanDiagrams';
import { storyName, tieKeyText, tieName, tiesFor, tiesText } from '../export/ties';
import { TieDots } from './TieDots';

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
}

const OPTS_KEY = 'wiring-sketchpad.installSheet';
/** Rows of steps that fit on one tote page, beside the pictures or across the page (measured from printed PDFs). */
const TOTE_ROWS = { pictures: 46, plain: 68 };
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
  /** Put up, or take down (backwards, with where things are stored). */
  takedown: boolean;
  buy: boolean;
  diagram: boolean;
}
const DEFAULTS: SheetOpts = { layout: 'tote', pages: 'one', picture: true, lit: true, notes: true, bins: true, steps: true, takedown: false, buy: true, diagram: false };
function readOpts(): SheetOpts {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(OPTS_KEY) ?? '{}') };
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
export function InstallSheet({ display, photoUrls, initialViewId, onClose, onSheet, onSheetPhoto }: Props) {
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
  const steps = useMemo(
    () => (opts.takedown ? takedownSteps(display, { viewId: scope || undefined }) : installSteps(display, { viewId: scope || undefined })),
    [display, scope, opts.takedown],
  );
  const shown = view ? [view] : views;
  const shopping = useMemo(() => takeoff(display, { viewId: scope || undefined }), [display, scope]);
  const bins = useMemo(() => (features().bins ? binsOf(display, { viewId: scope || undefined }).bins : []), [display, scope]);
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const tote = opts.layout === 'tote';
  const sheet = display.sheet ?? {};
  const litUrl = sheet.photo ? photoUrls[sheet.photo.photoId] : undefined;
  const canLit = !!features().sheetPhoto && !!onSheetPhoto;
  const tieKey = tieKeyText(display.marks);
  const parts: [keyof SheetOpts, string][] = [
    ...(sheet.photo ? [['lit', 'Your photo lit up'] as [keyof SheetOpts, string]] : []),
    ['picture', 'Photo with numbers'],
    ['steps', opts.takedown ? 'Take-down steps' : 'Plug-in steps'],
    ['notes', 'Notes'],
    ...(tote ? (bins.length ? [['bins', 'What is in which bin'] as [keyof SheetOpts, string]] : []) : ([['buy', 'What to buy'], ['diagram', 'Plan diagram']] as [keyof SheetOpts, string][])),
  ];

  const hasPictures = (opts.lit && !!sheet.photo) || (opts.picture && shown.length > 0);
  const more = tote && opts.pages === 'more';
  // About how many rows of steps one sideways page holds (outlet headings count as rows).
  const rows = steps.length + new Set(steps.map((s) => s.group)).size;
  const crowded = tote && !more && opts.steps && rows > (hasPictures ? TOTE_ROWS.pictures : TOTE_ROWS.plain);
  const outletCount = new Set(steps.filter((s) => display.nodes[s.group]?.kind === 'outlet').map((s) => s.group)).size;
  const pictures = (
    <>
      {opts.lit && sheet.photo && (
        <figure className="install-figure lit">
          {litUrl ? <img src={litUrl} alt={`${display.title} lit up`} /> : <div className="picture-wait">Getting the photo…</div>}
        </figure>
      )}
      {opts.picture &&
        shown.map((v) => <InstallPicture key={v.id} display={display} view={v} photoUrl={photoUrls[v.photoId]} steps={steps} ties={opts.takedown} />)}
    </>
  );
  const notes = opts.notes && (sheet.notes?.trim() || tote) && (
    <section className={`install-notes${sheet.notes?.trim() ? '' : ' blank'}`} aria-label="Notes">
      <h2>Notes</h2>
      {sheet.notes?.trim() ? <p>{sheet.notes.trim()}</p> : <div className="write-lines" aria-hidden="true" />}
    </section>
  );

  return (
    <div className="labels-page install-page" role="dialog" aria-modal="true" aria-label="Install sheet">
      {/* The tote page prints sideways; the full pages keep the printer's way round. */}
      {tote && <style>{'@media print { @page { size: landscape; margin: 0.35in; } }'}</style>}
      <div className="labels-controls no-print">
        <div className="labels-head">
          <strong>Install sheet · {display.title}</strong>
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
              <button type="button" aria-pressed={!more} className={!more ? 'on' : ''} onClick={() => set({ pages: 'one' })}>
                One page
              </button>
              <button type="button" aria-pressed={more} className={more ? 'on' : ''} onClick={() => set({ pages: 'more' })}>
                More pages
              </button>
            </div>
          )}
          <div className="seg" role="group" aria-label="Steps for">
            <button type="button" aria-pressed={!opts.takedown} className={!opts.takedown ? 'on' : ''} onClick={() => set({ takedown: false })}>
              Put up
            </button>
            <button type="button" aria-pressed={opts.takedown} className={opts.takedown ? 'on' : ''} onClick={() => set({ takedown: true })}>
              Take down
            </button>
          </div>
        </div>
        {onSheet && <SheetFields sheet={sheet} litUrl={litUrl} onSheet={onSheet} onSheetPhoto={canLit ? onSheetPhoto : undefined} />}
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
                : 'Prints sideways on one page: tape it to the long side of the tote. '
              : ''}
            Numbers on the photo match the steps. Tick the boxes as you go.
          </span>
        </div>
        {crowded && (
          <p className="sheet-hint" role="note">
            A long plan ({steps.length} steps): it may not fit on one page, and the print gets small. <b>More pages</b> puts the photos and notes on the first page and the steps after it, bigger.{' '}
            <button type="button" onClick={() => set({ pages: 'more' })}>
              Use more pages
            </button>
          </p>
        )}
      </div>

      <article className={`install-doc${tote ? ' tote' : ''}${more ? ' more' : ''}`}>
        <header className="install-title">
          <div>
            <h1>
              {display.title}
              {view ? ` · ${view.name}` : ''}
            </h1>
            {sheet.who?.trim() && <p className="install-who">{sheet.who.trim()}</p>}
          </div>
          <span>
            {opts.takedown ? 'Take-down sheet' : 'Install sheet'} · {today}
          </span>
          {tieKey && <span className="install-tiekey">Zip ties: {tieKey}</span>}
        </header>

        {more ? (
          <>
            <div className="tote-cover">
              {pictures}
              {notes}
              {opts.bins && bins.length > 0 && <BinList display={display} bins={bins} />}
            </div>
            {opts.steps && steps.length > 0 && (
              <p className="tote-next">
                {opts.takedown ? 'Take down' : 'Plug in'}: {steps.length} step{steps.length === 1 ? '' : 's'}
                {outletCount ? ` from ${outletCount} outlet${outletCount === 1 ? '' : 's'}` : ''}, starting on the next page.
              </p>
            )}
            {opts.steps && (
              <div className="tote-steps-pages">
                <p className="tote-running">
                  {display.title}
                  {view ? ` · ${view.name}` : ''}
                  {sheet.who?.trim() ? ` · ${sheet.who.trim()}` : ''}
                </p>
                <StepTree display={display} steps={steps} takedown={opts.takedown} />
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
            {opts.steps && <StepTree display={display} steps={steps} takedown={opts.takedown} />}
          </div>
        ) : (
          <>
            {pictures}

            {opts.steps && (
              <section className="install-steps" aria-label="Steps">
                <h2>{opts.takedown ? 'Take down, in this order' : 'Plug in, in this order'}</h2>
                {steps.length ? (
                  <ol>
                    {steps.map((s) => (
                      <li key={s.id} className={s.done ? 'done' : ''}>
                        <span className="box" aria-hidden="true">
                          {s.done ? '☑' : '☐'}
                        </span>
                        <b className="num">{s.n}.</b> <TieDots ties={tiesFor(display, s.id)} trailing decorative={opts.takedown} />
                        {s.text}
                        {s.done && <span className="sr-only"> (done)</span>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted">Nothing to {opts.takedown ? 'take down' : 'install'} yet.</p>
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
      </article>
    </div>
  );
}

/** Who and where, notes, and the photo of it lit up: typed here, kept with the plan. */
function SheetFields({ sheet, litUrl, onSheet, onSheetPhoto }: { sheet: SheetInfo; litUrl?: string; onSheet: (patch: Partial<SheetInfo>) => void; onSheetPhoto?: (file: File) => void }) {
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
          placeholder="Smith house · 12 Example St"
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
        </div>
      )}
    </fieldset>
  );
}

/** Where a step's item goes, short: "into the end", "tap 2", "GFCI", "2nd story". */
function stepDetail(display: Display, s: InstallStep, takedown: boolean): string[] {
  const n = display.nodes[s.id];
  const out: string[] = [];
  if (n.kind === 'outlet') {
    if (n.location) out.push(n.location);
    if (n.gfci) out.push('GFCI');
  }
  if (s.port) out.push(s.port === 'end' ? 'its end' : /^[A-Z]+$/.test(s.port) ? `by ${s.port}` : s.port);
  if (n.story && n.story >= 2) out.push(`${storyName(n.story)} story`);
  if (takedown) {
    const ties = tiesFor(display, s.id);
    if (ties) out.push(`add ${tiesText(ties)}${n.kind === 'cord' ? ' at each end' : ''}`);
    if (n.storage?.trim()) out.push(`→ ${n.storage.trim()}`);
  }
  return out;
}

/**
 * The steps as a tree, outlet by outlet: each thing under what it plugs into, its name first
 * and its code small, the number matching its badge on the photo. A screen reader hears the
 * whole sentence ("3. Plug C9 roofline run (L01) into Green cord (C01)."). Taking down, the
 * outlets are not steps (they stay), so each group gets its outlet as a heading.
 */
function StepTree({ display, steps, takedown }: { display: Display; steps: InstallStep[]; takedown: boolean }) {
  const rows: React.ReactNode[] = [];
  let group: string | undefined;
  for (const s of steps) {
    const n = display.nodes[s.id];
    const outlet = n.kind === 'outlet';
    if (s.group !== group) {
      group = s.group;
      const head = display.nodes[s.group];
      if (head?.kind !== 'outlet') rows.push(<li key={`h:${s.group}`} className="head" aria-hidden="true">Not plugged in yet in the plan</li>);
      else if (takedown) {
        const ties = tiesFor(display, head.id);
        rows.push(
          <li key={`h:${s.group}`} className="head outlet" aria-hidden="true">
            <span className="nm">{head.label.trim() || head.id}</span> <span className="code">{head.id}</span>
            {ties?.color && <span className="code"> · {tieName(ties.color).toLowerCase()} ties</span>}
          </li>,
        );
      }
    }
    const ties = tiesFor(display, s.id);
    const detail = stepDetail(display, s, takedown);
    // Under its outlet heading when taking down, so one level less.
    const level = Math.max(0, s.depth - (takedown ? 1 : 0));
    rows.push(
      <li key={s.id} className={`${s.done ? 'done' : ''}${outlet ? ' outlet' : ''}${s.loose ? ' loose' : ''}`} data-id={s.id}>
        <span className="sr-only">
          {s.n}. {s.text}
          {s.done ? ' (done)' : ''}
        </span>
        <span className="row" aria-hidden="true">
          <span className="box">{s.done ? '☑' : '☐'}</span>
          <b className="step-n">{s.n}</b>
          <span className="what" style={level ? { paddingLeft: `${Math.min(level, 6) * 0.8 + 1}em`, textIndent: '-1em' } : undefined}>
            {level > 0 && <span className="elbow">└</span>}
            <TieDots ties={outlet ? undefined : ties} trailing decorative />
            <span className="nm">{s.name || s.id}</span>
            {s.name && <> <span className="code">{s.id}</span></>}
            {outlet && ties?.color && <span className="code"> · {tieName(ties.color).toLowerCase()} ties</span>}
            {detail.length > 0 && <span className="detail"> · {detail.join(' · ')}</span>}
          </span>
        </span>
      </li>,
    );
  }
  return (
    <section className={`install-steps tree${steps.length > 24 ? ' many' : ''}`} aria-label="Steps">
      <h2>{takedown ? 'Take down, in this order' : 'Plug in, in this order'}</h2>
      {steps.length ? <ol>{rows}</ol> : <p className="muted">Nothing to {takedown ? 'take down' : 'install'} yet.</p>}
    </section>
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
            <b>{b.name}:</b> {b.items.map((id) => display.nodes[id]?.label.trim() || id).join(', ')}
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
    if (!photoUrl) return;
    let live = true;
    let made: string | undefined;
    const numbers: Record<string, number> = {};
    for (const s of steps) if (display.nodes[s.id]?.placements?.[view.id]) numbers[s.id] = s.n;
    // Take-down: each item's zip ties beside its number (D81).
    renderPicture(display, view, photoUrl, { night: false, items: true, cables: true, numbers, ties })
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

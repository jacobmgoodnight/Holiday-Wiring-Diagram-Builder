/**
 * Measure from above: the house on a public aerial photo. Tap along a roof edge (or line the
 * crosshair up and tap "+ Point"), then finish the run: name it and say whether it is level
 * (eaves, gutters), sloped (a gable's edge, with its pitch) or a garden bed (its corners; it
 * closes itself). The runs are saved with the display; back on the photo, Measure offers them as
 * known lengths, so drawing along the same edge gives the photo a long, steady scale.
 *
 * Adapted from the Goodnight Glow CRM's measure screen, for a browser app with no server: the
 * photos load straight from their sources, and the address lookup runs in a sandboxed frame
 * (browser/geocode.ts). Public photos lag new building by up to a few years, so each set says
 * how old its photo of the house is, the newest is picked, and an old one says so.
 */
import { useEffect, useRef, useState } from 'react';
import type { AerialMeasures, AerialRun, MeasuredLength } from '../model/types';
import { LengthChips, LengthForm } from './LengthForm';
import { lookUpAddress, whereAmI } from '../browser/geocode';
import { photoDates } from '../browser/aerialDates';
import { drawSnapshot } from '../browser/aerialSnapshot';
import { AerialMap } from './AerialMap';
import {
  type AerialSource,
  type PhotoDate,
  SOURCES,
  OLD_YEARS,
  dateText,
  googleMapsUrl,
  houseZoom,
  pickSource,
  sourceList,
  START,
  bedFeet,
  canKeep,
  feetText,
  isOutline,
  newRunId,
  outlineSqFt,
  pitchFactor,
  plannedMetres,
  FEET_PER_METRE,
  snapshotPlan,
  sourceFor,
  totalFeet,
} from './aerial';

type Pt = [number, number];
const NAMES = ['Front roofline', 'Garage', 'Back roofline', 'Side', 'Gable', 'Porch'];
const BED_NAMES = ['Front bed', 'Garden bed', 'Side bed', 'Walkway border', 'Bushes'];
const PITCHES = [4, 6, 8, 10, 12];

interface Props {
  aerial?: AerialMeasures;
  /** Every change worth keeping: a run saved or deleted, the house found, the photos switched. */
  onSave: (next: AerialMeasures) => void;
  /** Closing: where the map was, to open there next time. */
  onClose: (view: { center: Pt; zoom: number; source: AerialSource }) => void;
  /** Offer Esri World Imagery too (Plug & Glow). */
  esri?: boolean;
  /** Lengths you measured yourself (a tape, Google Maps): the same list as Measure's Google Maps panel. */
  lengths?: MeasuredLength[];
  onAddLength?: (l: MeasuredLength) => void;
  onRemoveLength?: (index: number) => void;
  /**
   * For the largest properties (D90): the view the map shows, as a photo to scale. Offered only
   * when given, and only on photos that may be kept (the State's and USGS's, not Esri's).
   */
  onUseAsPhoto?: (shot: { blob: Blob; width: number; feetPerPx: number; name: string }) => Promise<void>;
}

export function AerialMeasure({ aerial, onSave, onClose, esri = false, lengths = [], onAddLength, onRemoveLength, onUseAsPhoto }: Props) {
  const order = sourceList(esri);
  const [center, setCenter] = useState<Pt>(aerial?.center ?? START.center);
  const [zoom, setZoom] = useState(aerial?.zoom ?? START.zoom);
  const [source, setSource] = useState<AerialSource>(
    aerial?.source && order.includes(aerial.source) ? aerial.source : aerial?.center ? sourceFor(aerial.center) : 'in',
  );
  const [runs, setRuns] = useState<AerialRun[]>(aerial?.runs ?? []);
  const [draft, setDraft] = useState<Pt[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [selected, setSelected] = useState<string | undefined>();
  const [finding, setFinding] = useState(!aerial?.center);
  const view = useRef({ center, zoom, source });
  view.current = { center, zoom, source };
  const mapWrap = useRef<HTMLDivElement>(null);
  const [shooting, setShooting] = useState(false);
  const [shotError, setShotError] = useState('');

  const save = (next: AerialRun[], at: { center: Pt; zoom: number; source: AerialSource } = view.current) => {
    setRuns(next);
    onSave({ center: at.center, zoom: at.zoom, source: at.source, runs: next });
  };
  // How old each set's photo of the house is: asked when the house is found, or on opening.
  const [dates, setDates] = useState<Partial<Record<AerialSource, PhotoDate>>>({});
  const [checking, setChecking] = useState(false);
  const checkDates = (p: Pt, pickNewest: boolean) => {
    setChecking(true);
    void photoDates(p, order).then((d) => {
      setDates(d);
      setChecking(false);
      const best = pickSource(d, order, new Date().getFullYear());
      if (pickNewest && best) {
        const z = Math.min(houseZoom(best), view.current.zoom);
        setSource(best);
        setZoom(z);
        onSave({ center: view.current.center, zoom: z, source: best, runs: runsRef.current });
      }
    });
  };
  const runsRef = useRef(runs);
  runsRef.current = runs;
  useEffect(() => {
    if (aerial?.center) checkDates(aerial.center, !aerial.source);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTo = (p: Pt, src: AerialSource = sourceFor(p)) => {
    const z = 20;
    setCenter(p);
    setZoom(z);
    setSource(src);
    setFinding(false);
    save(runs, { center: p, zoom: z, source: src });
    checkDates(p, true);
  };
  const choose = (s: AerialSource) => {
    setSource(s);
    const z = Math.max(SOURCES[s].min, Math.min(houseZoom(s), view.current.zoom));
    setZoom(z);
    save(runs, { ...view.current, zoom: z, source: s });
  };

  // Escape: let go of the pick, then the run in progress, then close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (finishing) setFinishing(false);
      else if (selected) setSelected(undefined);
      else if (draft.length) setDraft([]);
      else onClose(view.current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finishing, selected, draft.length, onClose]);

  const pick = runs.find((r) => r.id === selected);
  const draftFeet = Math.round(plannedMetres(draft) * FEET_PER_METRE);
  const spec = SOURCES[source];
  const date = dates[source];
  const old = !!date && new Date().getFullYear() - Number(date.date.slice(0, 4)) >= OLD_YEARS;
  const label = (s: AerialSource) => {
    const d = dates[s];
    return [SOURCES[s].name, d ? dateText(d) : checking && s !== 'us' ? '…' : s === 'us' ? 'older' : '', SOURCES[s].detail].filter(Boolean).join(' · ');
  };
  // The sets worth listing: those with a photo here, USGS, and the one in use.
  const listed = order.filter((s) => s === source || s === 'us' || s === 'esri' || dates[s] || (checking && s !== 'in24'));

  /** The view on the map, as a photo in the plan (D90). */
  const useAsPhoto = async () => {
    const el = mapWrap.current?.querySelector<HTMLElement>('.aerial-map');
    const z = Math.max(spec.min, Math.min(spec.max, view.current.zoom));
    const plan = el ? snapshotPlan(source, view.current.center, z, el.clientWidth, el.clientHeight) : undefined;
    if (!plan || !onUseAsPhoto) return setShotError('Zoom in closer first.');
    setShooting(true);
    setShotError('');
    try {
      const blob = await drawSnapshot(plan, `${spec.credit}${date ? ` · photo ${dateText(date)}` : ''} · north is up`);
      await onUseAsPhoto({ blob, width: plan.width, feetPerPx: plan.feetPerPx, name: 'From above' });
    } catch (e) {
      setShotError(e instanceof Error ? e.message : 'Could not make the photo.');
      setShooting(false);
    }
  };
  const keeper = listed.find(canKeep) ?? 'us';

  return (
    <div className="aerial" role="dialog" aria-modal="true" aria-label="Measure from above">
      <header className="aerial-bar">
        <button type="button" onClick={() => onClose(view.current)}>
          ← Photo
        </button>
        <strong>
          <span className="wide-only">Measure from above</span>
        </strong>
        <select className="aerial-source" aria-label="Aerial photos" value={source} onChange={(e) => choose(e.target.value as AerialSource)}>
          {listed.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
      </header>

      <div className="aerial-map-wrap" ref={mapWrap}>
        <AerialMap
          source={source}
          center={center}
          zoom={zoom}
          onView={(c, z) => {
            setCenter(c);
            setZoom(z);
          }}
          runs={runs}
          draft={draft}
          selected={selected}
          onTap={(p) => {
            if (finishing) return;
            if (selected) setSelected(undefined);
            else setDraft((d) => [...d, p]);
          }}
          onPickRun={(id) => !draft.length && setSelected(id)}
          onOtherSource={() => choose(listed.find((s) => s !== source) ?? 'us')}
        />
        <div className="aerial-credit">
          {spec.credit}
          {date ? ` · photo ${dateText(date)}` : ''}
        </div>
      </div>
      {old && !finding && (
        <div className="aerial-old" role="status">
          This photo is from {dateText(date)}. A house built since then won't be on it yet
          {listed.length > 2 ? ': try another photo at the top, or' : ':'} tape the front wall along the ground (the eaves reach about 1 ft past each
          end) and type that length in the photo's Measure.
        </div>
      )}

      <div className="aerial-panel">
        {finding ? (
          <FindHouse esri={esri} onFound={goTo} onSkip={() => setFinding(false)} />
        ) : finishing ? (
          <FinishRun
            points={draft}
            onCancel={() => setFinishing(false)}
            onSave={(run) => {
              setFinishing(false);
              setDraft([]);
              save([...runs, run]);
            }}
          />
        ) : draft.length > 0 ? (
          <div className="aerial-stack">
            <b aria-live="polite">
              New run: {draft.length} {draft.length === 1 ? 'point' : 'points'}
              {draft.length > 1 && ` · ${draftFeet} ft`}
            </b>
            <div className="aerial-row">
              <button type="button" onClick={() => setDraft((d) => [...d, view.current.center])}>
                + Point
              </button>
              <button type="button" onClick={() => setDraft((d) => d.slice(0, -1))}>
                Undo
              </button>
              <button type="button" className="primary" disabled={draft.length < 2} onClick={() => setFinishing(true)}>
                Finish run
              </button>
              <button type="button" onClick={() => setDraft([])}>
                Cancel
              </button>
            </div>
          </div>
        ) : pick ? (
          <div className="aerial-stack">
            <b>
              {pick.name} · {feetText(pick)}
            </b>
            <span className="muted">
              {pick.kind === 'sloped' ? `Sloped edge, ${pick.pitch}/12 pitch` : isOutline(pick) ? `Garden bed: ${outlineSqFt(pick.points)} sq ft inside` : 'Level edge'}
            </span>
            <div className="aerial-row">
              <button type="button" onClick={() => setSelected(undefined)}>
                Done
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setSelected(undefined);
                  save(runs.filter((r) => r.id !== pick.id));
                }}
              >
                Delete run
              </button>
            </div>
          </div>
        ) : (
          <div className="aerial-stack">
            <div className="aerial-row">
              <b aria-label="Measured">
                {runs.length === 0
                  ? 'No runs yet'
                  : !runs.some(isOutline)
                    ? `Total ${totalFeet(runs)} ft`
                    : runs.every(isOutline)
                      ? `Beds ${bedFeet(runs)} ft around`
                      : `Total ${totalFeet(runs)} ft · beds ${bedFeet(runs)} ft around`}
              </b>
              <button type="button" onClick={() => setDraft([view.current.center])}>
                + Point
              </button>
              <button type="button" className="link" onClick={() => setFinding(true)}>
                Find the house
              </button>
              {/* Google Maps' own Measure distance, on the spot this map shows when tapped (D68). */}
              <a
                className="link"
                href={googleMapsUrl(view.current.center)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.currentTarget.href = googleMapsUrl(view.current.center);
                }}
              >
                🗺 Google Maps ↗
              </a>
            </div>
            {runs.length > 0 && (
              <ul className="aerial-runs" aria-label="Runs measured from above">
                {runs.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => setSelected(r.id)}>
                      <span>{r.name}</span>
                      <span>
                        {feetText(r)}
                        {r.kind === 'sloped' ? ` · ${r.pitch}/12` : ''}
                        {isOutline(r) ? ` · ${outlineSqFt(r.points)} sq ft` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <span className="muted">
              {runs.length
                ? 'Back on the photo, tap Measure and draw a line along the same edge, then pick its name: a long edge gives a steadier scale than a door.'
                : 'Tap along a roof edge, corner to corner (or line up the crosshair and tap + Point). Long level edges, like the front eaves, help the photo most.'}
            </span>
            {onUseAsPhoto && (
              <details className="aerial-typed aerial-topdown">
                <summary>Big property? Use this view as a photo</summary>
                <div className="aerial-stack">
                  <span className="muted">
                    For the largest properties only: a long drive, a fence line or a row of trees is easiest to plan from straight above. What
                    the map shows now becomes a photo in this plan, to scale, north up: draw lights and place outlets on it like any photo.
                    Its lengths are estimates.
                  </span>
                  {canKeep(source) ? (
                    <button type="button" className="primary" disabled={shooting} onClick={() => void useAsPhoto()}>
                      {shooting ? 'Making the photo…' : '📸 Use this view as a photo'}
                    </button>
                  ) : (
                    <span className="muted">
                      Esri's photos can be measured on, not kept in a plan.{' '}
                      <button type="button" className="link" onClick={() => choose(keeper)}>
                        Use {SOURCES[keeper].name}'s photo
                      </button>
                    </span>
                  )}
                  {shotError && (
                    <span className="aerial-error" role="alert">
                      {shotError}
                    </span>
                  )}
                </div>
              </details>
            )}
            {onAddLength && onRemoveLength && (
              <details className="aerial-typed" open={lengths.length > 0 || undefined}>
                <summary>Measured in Google Maps or with a tape? Add it here</summary>
                <div className="gmaps" role="group" aria-label="Lengths you measured yourself">
                  <span className="muted">
                    A garage door you taped, an edge from{' '}
                    <a
                      href={googleMapsUrl(view.current.center)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.currentTarget.href = googleMapsUrl(view.current.center);
                      }}
                    >
                      Google Maps ↗
                    </a>{' '}
                    (satellite view on this spot: press and hold one end of the edge, tap the pin's name, Measure distance, move the map to
                    the other end): type it or 📋 paste it. It is offered on the photo with the runs above.
                  </span>
                  <LengthForm
                    onAdd={onAddLength}
                    via="measured"
                    fallbackName="Measured length"
                    placeholder="Garage door"
                    names={['Garage door', 'Front door', 'Front eave', 'Garage eave']}
                  />
                  <LengthChips lengths={lengths} onRemove={onRemoveLength} />
                </div>
              </details>
            )}
          </div>
        )}
        <p className="aerial-note muted">Estimates from public aerial photos, a planning aid. Check on site before cutting lights to length.</p>
      </div>
    </div>
  );
}

function FindHouse({ esri, onFound, onSkip }: { esri: boolean; onFound: (p: Pt) => void; onSkip: () => void }) {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const run = async (how: () => Promise<Pt | null>) => {
    setBusy(true);
    setNote('');
    try {
      const p = await how();
      if (p) onFound(p);
      else setNote("No match. Brand-new streets are often not in the Census list yet: tap “I'm at the house”, or type an older street nearby and move the map from there.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="aerial-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (address.trim()) void run(async () => {
          const hit = await lookUpAddress(address.trim());
          return hit ? [hit.lat, hit.lng] : null;
        });
      }}
    >
      <b>Find the house</b>
      <div className="aerial-row">
        <input
          type="text"
          aria-label="Street address"
          placeholder="123 Example St, Indianapolis, IN 46220"
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <button type="submit" className="primary" disabled={busy || !address.trim()}>
          {busy ? 'Finding…' : 'Find'}
        </button>
      </div>
      <div className="aerial-row">
        <button type="button" disabled={busy} onClick={() => void run(whereAmI)}>
          📍 I'm at the house
        </button>
        <button type="button" className="link" onClick={onSkip}>
          Move the map myself
        </button>
      </div>
      {note && (
        <span className="aerial-error" role="alert">
          {note}
        </span>
      )}
      <span className="muted">
        The address goes only to the US Census Bureau's public lookup, to find the spot; “I'm at the house” stays on this device.
        The photos come from {esri ? 'Esri, ' : ''}the State of Indiana or USGS. Nothing else leaves this device.
      </span>
    </form>
  );
}

function FinishRun({ points, onCancel, onSave }: { points: Pt[]; onCancel: () => void; onSave: (run: AerialRun) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AerialRun['kind']>('level');
  const [pitch, setPitch] = useState(6);
  const bed = kind === 'outline';
  const run: AerialRun = {
    id: newRunId(),
    name: name.trim() || (bed ? 'Garden bed' : 'Roof edge'),
    kind,
    ...(kind === 'sloped' ? { pitch } : {}),
    points,
  };
  return (
    <form
      className="aerial-stack"
      aria-label="Finish this run"
      onSubmit={(e) => {
        e.preventDefault();
        if (!bed || points.length >= 3) onSave(run);
      }}
    >
      <b>Finish this run</b>
      <input type="text" aria-label="Run name" placeholder={bed ? 'Front bed' : 'Front roofline'} value={name} onChange={(e) => setName(e.target.value)} />
      <span className="aerial-chips" role="group" aria-label="Quick names">
        {(bed ? BED_NAMES : NAMES).map((n) => (
          <button key={n} type="button" className={`chip${name === n ? ' on' : ''}`} aria-pressed={name === n} onClick={() => setName(n)}>
            {n}
          </button>
        ))}
      </span>
      <span className="seg aerial-kind" role="group" aria-label="Edge">
        {(
          [
            ['level', 'Level edge (eaves)'],
            ['sloped', 'Sloped edge (gable)'],
            ['outline', 'Garden bed'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </span>
      {kind === 'sloped' && (
        <>
          <span className="aerial-chips" role="group" aria-label="Pitch">
            {PITCHES.map((p) => (
              <button key={p} type="button" className={`chip${pitch === p ? ' on' : ''}`} aria-pressed={pitch === p} onClick={() => setPitch(p)}>
                {p}/12
              </button>
            ))}
          </span>
          <span className="muted">
            From above, a sloped edge looks shorter than it is; {pitch}/12 adds {Math.round((pitchFactor(pitch) - 1) * 100)}%. Not sure? 6/12 is common.
          </span>
        </>
      )}
      {bed && (
        <span className="muted">
          {points.length < 3 ? 'Tap at least 3 corners around the bed first.' : 'The outline closes itself: the last corner joins the first.'}
        </span>
      )}
      <b aria-label="Length">
        {feetText(run)}
        {bed && points.length >= 3 ? ` · ${outlineSqFt(points)} sq ft` : ''}
      </b>
      <div className="aerial-row">
        <button type="submit" className="primary" disabled={bed && points.length < 3}>
          Save run
        </button>
        <button type="button" onClick={onCancel}>
          Back
        </button>
      </div>
    </form>
  );
}

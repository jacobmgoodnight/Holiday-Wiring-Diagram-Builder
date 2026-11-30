/**
 * Measure from above: the house on a public aerial photo. Tap along a roof edge (or line the
 * crosshair up and tap "+ Point"), then finish the run: name it and say whether it is level
 * (eaves, gutters), sloped (a gable's edge, with its pitch) or a garden bed (its corners; it
 * closes itself). The runs are saved with the display; back on the photo, Measure offers them as
 * known lengths, so drawing along the same edge gives the photo a long, steady scale.
 *
 * Adapted from the Goodnight Glow CRM's measure screen, for a browser app with no server: the
 * photos load straight from the State of Indiana or USGS, and the address lookup runs in a
 * sandboxed frame (browser/geocode.ts).
 */
import { useEffect, useRef, useState } from 'react';
import type { AerialMeasures, AerialRun } from '../model/types';
import { lookUpAddress, whereAmI } from '../browser/geocode';
import { AerialMap } from './AerialMap';
import {
  type AerialSource,
  SOURCES,
  START,
  bedFeet,
  feetText,
  isOutline,
  newRunId,
  outlineSqFt,
  pitchFactor,
  plannedMetres,
  FEET_PER_METRE,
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
}

export function AerialMeasure({ aerial, onSave, onClose }: Props) {
  const [center, setCenter] = useState<Pt>(aerial?.center ?? START.center);
  const [zoom, setZoom] = useState(aerial?.zoom ?? START.zoom);
  const [source, setSource] = useState<AerialSource>(aerial?.source ?? (aerial?.center ? sourceFor(aerial.center) : 'in'));
  const [runs, setRuns] = useState<AerialRun[]>(aerial?.runs ?? []);
  const [draft, setDraft] = useState<Pt[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [selected, setSelected] = useState<string | undefined>();
  const [finding, setFinding] = useState(!aerial?.center);
  const view = useRef({ center, zoom, source });
  view.current = { center, zoom, source };

  const save = (next: AerialRun[], at: { center: Pt; zoom: number; source: AerialSource } = view.current) => {
    setRuns(next);
    onSave({ center: at.center, zoom: at.zoom, source: at.source, runs: next });
  };
  const goTo = (p: Pt, src: AerialSource = sourceFor(p)) => {
    const z = src === 'in' ? 20 : 18;
    setCenter(p);
    setZoom(z);
    setSource(src);
    setFinding(false);
    save(runs, { center: p, zoom: z, source: src });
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

  return (
    <div className="aerial" role="dialog" aria-modal="true" aria-label="Measure from above">
      <header className="aerial-bar">
        <button type="button" onClick={() => onClose(view.current)}>
          ← Photo
        </button>
        <strong>
          <span className="wide-only">Measure from above</span>
        </strong>
        <span className="seg" role="group" aria-label="Aerial photos">
          {(['in', 'us'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={source === s ? 'on' : ''}
              aria-pressed={source === s}
              onClick={() => {
                setSource(s);
                setZoom((z) => Math.max(SOURCES[s].min, Math.min(SOURCES[s].max, z)));
              }}
            >
              {SOURCES[s].name}
            </button>
          ))}
        </span>
      </header>

      <div className="aerial-map-wrap">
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
          onOtherSource={() => {
            const s = source === 'in' ? 'us' : 'in';
            setSource(s);
            setZoom((z) => Math.max(SOURCES[s].min, Math.min(SOURCES[s].max, z)));
          }}
        />
        <div className="aerial-credit">{spec.credit}</div>
      </div>

      <div className="aerial-panel">
        {finding ? (
          <FindHouse onFound={goTo} onSkip={() => setFinding(false)} />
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
          </div>
        )}
        <p className="aerial-note muted">Estimates from public aerial photos, a planning aid. Check on site before cutting lights to length.</p>
      </div>
    </div>
  );
}

function FindHouse({ onFound, onSkip }: { onFound: (p: Pt) => void; onSkip: () => void }) {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const run = async (how: () => Promise<Pt | null>) => {
    setBusy(true);
    setNote('');
    try {
      const p = await how();
      if (p) onFound(p);
      else setNote('No match for that address. Check the spelling, add the city and ZIP, or move the map yourself.');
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
          placeholder="123 Main St, Indianapolis, IN 46220"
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
        The photos come from the State of Indiana (6-inch) or USGS. Nothing else leaves this device.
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

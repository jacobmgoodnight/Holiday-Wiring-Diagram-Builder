/**
 * The Measure banner: the measurements so far (and whether they agree), then the length of the
 * line just drawn, with sizes of common things and lengths measured elsewhere to pick from.
 * Its form starts afresh each time Measure is chosen (the editor keys it).
 */
import { useState } from 'react';
import type { KnownLength } from '../store/backend';
import type { Measure, MeasuredLength, PhotoView } from '../model/types';
import { measureSpread } from './actions';
import type { Pt } from './geometry';
import { GoogleLengths } from './GoogleLengths';
import { MEASURE_REFS, YARD_REFS } from './measureRefs';

export interface MeasureBannerProps {
  view: PhotoView;
  /** The line just drawn (both ends tapped), as fractions of the photo. */
  line?: [Pt, Pt];
  onAddMeasure: (m: Measure) => void;
  onRemoveMeasure: (index: number) => void;
  /** Lengths measured elsewhere (roof edges from above), offered as known lengths. */
  knownLengths?: KnownLength[];
  onMeasureFromAbove?: () => void;
  maps?: { lengths: MeasuredLength[]; url: string; onAdd: (l: MeasuredLength) => void; onRemove: (index: number) => void };
}

export function MeasureBanner(props: MeasureBannerProps) {
  const { view, line } = props;
  const [feet, setFeet] = useState('');
  /** What the measured line is, when picked from the size chips. */
  const [refName, setRefName] = useState<string | undefined>();
  /** The measured thing is on the house, or lying in the yard. */
  const [measureOn, setMeasureOn] = useState<'house' | 'yard'>('house');
  /** The Google Maps lengths panel. */
  const [gmaps, setGmaps] = useState(false);
  const scaleFeet = Number(feet);
  const spread = view.measures ? measureSpread(view.measures, view) : undefined;

  return (
    <>
      {!!view.measures?.length && (
        <span className="measure-list" aria-label="Measurements">
          Scale from{' '}
          {view.measures.map((m, i) => (
            <span key={i} className="chip measure-chip">
              {m.name ? `${m.name} ` : ''}
              {+m.ft.toFixed(2)} ft{m.on === 'yard' ? ' · yard' : ''}
              <button type="button" aria-label={`Remove measurement ${i + 1}`} onClick={() => props.onRemoveMeasure(i)}>
                ✕
              </button>
            </span>
          ))}
          {spread !== undefined &&
            (spread <= 0.06 ? (
              <b className="snap-note"> ✓ They agree within {Math.max(1, Math.round(spread * 100))}%.</b>
            ) : (
              <b className="warn-note">
                {' '}
                ⚠ They differ by {Math.round(spread * 100)}%: things nearer or farther than your lights scale differently.
              </b>
            ))}
          {view.yard &&
            (view.yard.k !== undefined ? (
              <b className="snap-note"> ✓ The yard scale follows the depth.</b>
            ) : (
              <span className="muted"> Yard: measure one more thing on the ground, nearer or farther, so the yard scale follows the depth.</span>
            ))}
        </span>
      )}
      {line ? (
        <form
          className="scale-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (scaleFeet > 0) props.onAddMeasure({ a: line[0], b: line[1], ft: scaleFeet, name: refName, ...(measureOn === 'yard' ? { on: 'yard' as const } : {}) });
          }}
        >
          <label>
            That line is{' '}
            <input
              autoFocus
              inputMode="decimal"
              aria-label="Length in feet"
              value={feet}
              onChange={(e) => {
                setFeet(e.target.value);
                setRefName(undefined);
              }}
              size={4}
            />{' '}
            ft
          </label>
          <button type="submit" className="primary" disabled={!(scaleFeet > 0)}>
            Save
          </button>
          <span className="seg measure-on" role="group" aria-label="Where it is">
            {(
              [
                ['house', 'On the house'],
                ['yard', 'In the yard'],
              ] as const
            ).map(([k, name]) => (
              <button
                key={k}
                type="button"
                aria-pressed={measureOn === k}
                className={measureOn === k ? 'on' : ''}
                onClick={() => {
                  setMeasureOn(k);
                  setRefName(undefined);
                }}
              >
                {name}
              </button>
            ))}
          </span>
          <span className="measure-refs" role="group" aria-label="Common sizes">
            {(measureOn === 'yard' ? YARD_REFS : MEASURE_REFS).map((r) => (
              <button
                key={r.name}
                type="button"
                className="chip"
                onClick={() => {
                  setFeet(String(r.ft));
                  setRefName(r.name);
                }}
              >
                {r.name} {r.size}
              </button>
            ))}
          </span>
          {!!props.knownLengths?.length && (
            <span className="measure-refs" role="group" aria-label="Measured lengths">
              <span className="measure-refs-title">Your measured lengths: draw your line along the same edge</span>
              {props.knownLengths.map((k) => (
                <button
                  key={`${k.name}-${k.ft}`}
                  type="button"
                  className="chip"
                  title={k.note}
                  onClick={() => {
                    setFeet(String(k.ft));
                    setRefName(`${k.name} (${k.via ?? 'from above'})`);
                  }}
                >
                  {k.name} {k.ft} ft
                </button>
              ))}
            </span>
          )}
        </form>
      ) : (
        <>
        <span>
          {view.measures?.length
            ? 'Add another to check the scale: tap both ends of something else you know.'
            : 'Tap both ends of something you know the size of, like a double garage door (16 ft) or the front door (3 ft wide).'}{' '}
          <details className="measure-tips">
            <summary>Tips</summary>A front door is almost always 3 ft wide and 6 ft 8 in tall; a single garage door 8 or 9 ft.
            Windows vary (often 3 ft, but 2 to 4 ft). Most accurate: something long, on the same wall as your lights, in a
            photo taken straight on from across the street. Two measurements that agree mean you can trust the lengths.
            For stakes, bushes and cords across the lawn, also measure two things lying in the yard at different
            distances (a sidewalk square near you, the front walk by the door) and pick “In the yard”: things nearer
            the camera look bigger, and the yard scale follows that.
          </details>
          {props.maps ? (
            <>
              {' '}
              <button
                type="button"
                className="from-above"
                aria-expanded={gmaps}
                onClick={() => setGmaps((v) => !v)}
                title="Measure a long roof edge in Google Maps and type it in, for a steadier scale"
              >
                🗺 Google Maps {gmaps ? '▴' : '▾'}
              </button>
            </>
          ) : (
            props.onMeasureFromAbove && (
              <>
                {' '}
                <button type="button" className="from-above" onClick={props.onMeasureFromAbove} title="Measure long roof edges on an aerial photo, for a steadier scale">
                  🛰 Measure from above
                </button>
              </>
            )
          )}
        </span>
        {props.maps && gmaps && (
          <GoogleLengths
            lengths={props.maps.lengths}
            mapsUrl={props.maps.url}
            onAdd={props.maps.onAdd}
            onRemove={props.maps.onRemove}
            onMeasureFromAbove={props.onMeasureFromAbove}
          />
        )}
        </>
      )}
    </>
  );
}

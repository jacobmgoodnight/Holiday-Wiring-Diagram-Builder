/**
 * Lengths from Google Maps, in Measure: open Google Maps in satellite view at the house, measure a
 * long roof edge there with its own Measure distance, and type the length in. Back on the photo,
 * draw a line along the same edge and pick its name: a long edge gives a steadier scale than a
 * door. Using Google's tool and typing the result is fine by its terms; copying its imagery into
 * the app to trace would not be.
 */
import { useState } from 'react';
import type { MeasuredLength } from '../model/types';
import { feetFromText } from './lengthText';

/** Reading the clipboard (asks the browser; on iPhone a "Paste" bubble). */
const canRead = () => typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

interface Props {
  lengths: MeasuredLength[];
  mapsUrl: string;
  onAdd: (l: MeasuredLength) => void;
  onRemove: (index: number) => void;
  /** Measure on aerial photos in the app instead (when offered). */
  onMeasureFromAbove?: () => void;
}

export function GoogleLengths({ lengths, mapsUrl, onAdd, onRemove, onMeasureFromAbove }: Props) {
  const [name, setName] = useState('');
  const [ft, setFt] = useState('');
  const [note, setNote] = useState('');
  /** A length found in copied text goes in the feet box. */
  const takeText = (text: string) => {
    const v = feetFromText(text);
    if (v === undefined) return false;
    setFt(String(v));
    setNote('');
    return true;
  };
  const feet = parseFloat(ft.replace(',', '.'));
  const ok = Number.isFinite(feet) && feet > 0 && feet < 1000;
  return (
    <div className="gmaps" role="group" aria-label="Lengths from Google Maps">
      <span>
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
          Open Google Maps ↗
        </a>{' '}
        in satellite view, measure a long roof edge, then add it here.{' '}
        <details className="measure-tips">
          <summary>How</summary>
          Phone: press and hold one end of the edge to drop a pin, tap the pin's name at the bottom, then Measure distance; move the map
          until the circle sits on the other end. Computer: right-click one end, choose Measure distance, click the other end. The length
          shows at the bottom. The front eaves or the garage are best: long and straight. To skip typing, copy the measurement
          (computer: select it; iPhone: take a screenshot, open it, press and hold the number, Copy) and tap 📋 Paste.
        </details>
      </span>
      <form
        className="gmaps-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          onAdd({ name: name.trim() || 'Google Maps length', ft: Math.round(feet * 10) / 10 });
          setName('');
          setFt('');
        }}
      >
        <input
          type="text"
          aria-label="What you measured"
          placeholder="Front eave"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onPaste={(e) => {
            // Google's "Total distance: 42.30 ft" pasted here: the length goes in the feet box.
            const text = e.clipboardData.getData('text');
            if (/[a-z'’"]/i.test(text) && /\d/.test(text) && takeText(text)) e.preventDefault();
          }}
        />
        <input
          type="text"
          inputMode="decimal"
          aria-label="Its length in feet"
          placeholder="42"
          value={ft}
          onChange={(e) => setFt(e.target.value)}
          onPaste={(e) => {
            if (takeText(e.clipboardData.getData('text'))) e.preventDefault();
          }}
        />
        <span>ft</span>
        {canRead() && (
          <button
            type="button"
            title="Paste a length you copied from Google Maps"
            onClick={async () => {
              try {
                if (!takeText(await navigator.clipboard.readText())) setNote('No length on the clipboard: copy the measurement first, or type it.');
              } catch {
                setNote('The browser did not allow pasting here: press and hold the feet box and choose Paste, or type it.');
              }
            }}
          >
            📋 Paste
          </button>
        )}
        <button type="submit" disabled={!ok}>
          Add
        </button>
      </form>
      {note && (
        <span className="muted" role="status">
          {note}
        </span>
      )}
      {lengths.length > 0 && (
        <>
          <span className="measure-refs" aria-label="Lengths you added">
            {lengths.map((l, i) => (
              <span key={`${l.name}-${i}`} className="chip measure-chip">
                {l.name} {l.ft} ft
                <button type="button" aria-label={`Remove ${l.name}`} onClick={() => onRemove(i)}>
                  ✕
                </button>
              </span>
            ))}
          </span>
          <b className="snap-note">Now tap both ends of the same edge on this photo, then pick its name.</b>
        </>
      )}
      {onMeasureFromAbove && (
        <button type="button" className="link" onClick={onMeasureFromAbove}>
          🛰 Or measure on aerial photos in the app
        </button>
      )}
    </div>
  );
}

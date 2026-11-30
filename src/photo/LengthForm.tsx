/**
 * Adding a length you measured yourself (Google Maps' Measure distance, a tape on the garage
 * door), and the list of them: typed, or 📋 pasted from copied text (only the feet are kept).
 * Shared by Measure's Google Maps panel and Measure from above; one list for both.
 */
import { useState } from 'react';
import type { MeasuredLength } from '../model/types';
import { feetFromText } from './lengthText';

/** Reading the clipboard (asks the browser; on iPhone a "Paste" bubble). */
const canRead = () => typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

interface FormProps {
  onAdd: (l: MeasuredLength) => void;
  /** Where these lengths come from, kept with each ("Google Maps", "measured"). */
  via: string;
  /** Name used when none is typed. */
  fallbackName: string;
  placeholder?: string;
  /** Quick names to tap. */
  names?: string[];
}

export function LengthForm({ onAdd, via, fallbackName, placeholder = 'Front eave', names }: FormProps) {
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
    <>
      {names && (
        <span className="measure-refs" role="group" aria-label="Quick names">
          {names.map((n) => (
            <button key={n} type="button" className={`chip${name === n ? ' on' : ''}`} aria-pressed={name === n} onClick={() => setName(n)}>
              {n}
            </button>
          ))}
        </span>
      )}
      <form
        className="gmaps-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          onAdd({ name: name.trim() || fallbackName, ft: Math.round(feet * 10) / 10, via });
          setName('');
          setFt('');
        }}
      >
        <input
          type="text"
          aria-label="What you measured"
          placeholder={placeholder}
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
            title="Paste a length you copied (Google Maps' Measure distance, a note)"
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
    </>
  );
}

/** The lengths added, each with ✕ to remove it. */
export function LengthChips({ lengths, onRemove }: { lengths: MeasuredLength[]; onRemove: (index: number) => void }) {
  if (!lengths.length) return null;
  return (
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
  );
}

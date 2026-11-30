/**
 * Lengths from Google Maps, in Measure: open Google Maps in satellite view at the house, measure a
 * long roof edge there with its own Measure distance, and type the length in. Back on the photo,
 * draw a line along the same edge and pick its name: a long edge gives a steadier scale than a
 * door. Using Google's tool and typing the result is fine by its terms; copying its imagery into
 * the app to trace would not be.
 */
import type { MeasuredLength } from '../model/types';
import { LengthChips, LengthForm } from './LengthForm';

interface Props {
  lengths: MeasuredLength[];
  mapsUrl: string;
  onAdd: (l: MeasuredLength) => void;
  onRemove: (index: number) => void;
  /** Measure on aerial photos in the app instead (when offered). */
  onMeasureFromAbove?: () => void;
}

export function GoogleLengths({ lengths, mapsUrl, onAdd, onRemove, onMeasureFromAbove }: Props) {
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
      <LengthForm onAdd={onAdd} via="Google Maps" fallbackName="Google Maps length" />
      <LengthChips lengths={lengths} onRemove={onRemove} />
      {lengths.length > 0 && <b className="snap-note">Now tap both ends of the same edge on this photo, then pick its name.</b>}
      {onMeasureFromAbove && (
        <button type="button" className="link" onClick={onMeasureFromAbove}>
          🛰 Or measure on aerial photos in the app
        </button>
      )}
    </div>
  );
}

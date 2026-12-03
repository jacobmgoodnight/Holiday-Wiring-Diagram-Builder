import type { Display, PhotoView } from '../model/types';
import { hasScale } from './geometry';
import type { PhotoIntent } from './intent';

/**
 * "Start here" at the top of "+ Add item" on a photo without an outlet or a scale yet:
 * everything plugs into an outlet, and measuring makes lengths and cords come out right.
 */
export function StartHere({ display, view, onPlace }: { display: Display; view: Pick<PhotoView, 'id' | 'feetPerPx' | 'yard'>; onPlace: (it: PhotoIntent) => void }) {
  const onPhoto = Object.values(display.nodes).filter((n) => n.placements?.[view.id]);
  const hasOutlet = onPhoto.some((n) => n.kind === 'outlet');
  if (hasOutlet && hasScale(view)) return null;
  const waiting = Object.values(display.nodes).find((n) => n.kind === 'outlet' && !n.placements?.[view.id]);
  return (
    <section className="start-here" aria-label="Start here">
      <h3>Start here</h3>
      <p className="muted small">
        {!hasOutlet ? 'Put an outlet on the photo first: everything plugs into one.' : ''}
        {!hasScale(view) ? ' Measuring the photo makes lengths, bulbs and cords come out right.' : ''}
      </p>
      <div className="start-row">
        {!hasOutlet && (
          <button
            type="button"
            className="primary"
            onClick={() => onPlace(waiting ? { type: 'place', nodeId: waiting.id, name: `${waiting.id} ${waiting.label}` } : { type: 'place', presetId: 'outlet', name: 'Outlet' })}
          >
            🔌 {waiting ? `Place ${waiting.id} ${waiting.label}` : 'Add an outlet'}
          </button>
        )}
        {!hasScale(view) && (
          <button type="button" onClick={() => onPlace({ type: 'scale' })}>
            📏 Measure the photo
          </button>
        )}
      </div>
    </section>
  );
}

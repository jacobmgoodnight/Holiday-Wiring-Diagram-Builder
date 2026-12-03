/**
 * The banner while drawing a run or outlining a bush: what to tap, how many points so far, the
 * female it starts on, Undo point, the shape (free, outline, arch, wrap), Done and Cancel, the
 * optional drawing helpers, and the light's style. The editor keeps the run being drawn
 * (`trace.ts`); this only shows it and passes the buttons on.
 */
import { prettyPort } from '../diagram/layout';
import { drawnAsLights, runStyle } from './geometry';
import type { LightNode, PhotoIntent } from './intent';
import { type LightOpts, LightOptions } from './LightOptions';
import { type DrawShape, SHAPE_HINT } from './shapes';
import { type ShapeMode, type Trace, corners as cornersOf, tapsFor } from './trace';

/** Shape choices while drawing a run. */
export const SHAPES: [DrawShape, string][] = [
  ['free', 'Free'],
  ['outline', '▭ Outline'],
  ['arch', '⌒ Arch'],
  ['wrap', '🌀 Wrap'],
];

export interface DrawBannerProps {
  drawing: Extract<PhotoIntent, { type: 'draw' }>;
  /** The item (or preset) being drawn, and the same with the chosen look. */
  draftBase?: LightNode;
  draftNode?: LightNode;
  trace: Trace;
  shapeMode: DrawShape;
  /** A mega tree: tap its top, then both sides of the base. */
  fan: boolean;
  /** The shape being tapped, if not tapping along. */
  shapeKind?: ShapeMode;
  /** Suggested edges showing (each has a +). */
  suggestions: number;
  /** Tapping along a run (not a bush, a shape or a mega tree): Suggest edges is offered. */
  freeRun: boolean;
  follow: boolean;
  suggest: boolean;
  /** The photo's edges are still being worked out. */
  reading: boolean;
  opts?: LightOpts;
  showStyle: boolean;
  onUndo: () => void;
  onShape: (shape: DrawShape) => void;
  onDone: () => void;
  onCancel: () => void;
  onFollow: () => void;
  onSuggest: () => void;
  onToggleStyle: () => void;
  onOpts: (patch: Partial<LightOpts>) => void;
}

export function DrawBanner(props: DrawBannerProps) {
  const { drawing, draftBase, draftNode, trace, shapeMode, fan, shapeKind, suggestions, freeRun, follow, suggest, reading, opts, showStyle } = props;
  const corners = cornersOf(trace);
  const snap = trace.snap;
  return (
      <>
        <span>
          {fan
            ? 'Tap the top of the tree, then the left and right of its base, for '
            : shapeMode !== 'free'
              ? `${SHAPE_HINT[shapeMode]} for `
              : drawing.area
                ? 'Tap around the bush to outline '
                : 'Tap along the house to draw '}
          <b>{drawing.name}</b>
          {drawing.target?.parent ? (
            <>
              {' '}
              (plugs into <b>{drawing.target.parent}</b>)
            </>
          ) : null}
          . {corners ? `${corners} point${corners === 1 ? '' : 's'}.` : drawing.area ? 'Start where it plugs in.' : 'Start at the plug end, or on an open female to plug in there.'}
          {suggestions > 0 && <span className="muted"> Or tap + on a dashed edge to add all of it.</span>}
          {snap && (
            <>
              {' '}
              <b className="snap-note">
                ✓ Plugs into {snap.parent} {prettyPort(snap.port)}
              </b>
            </>
          )}
        </span>
        <button type="button" disabled={!trace.points.length} onClick={props.onUndo}>
          Undo point
        </button>
        {!drawing.area && (!draftBase || drawnAsLights(draftBase)) && (
          <span className="seg shape-seg" role="group" aria-label="Shape">
            {SHAPES.map(([k, name]) => (
              <button
                key={k}
                type="button"
                className={shapeMode === k ? 'on' : ''}
                aria-pressed={shapeMode === k}
                onClick={() => props.onShape(k)}
              >
                {name}
              </button>
            ))}
          </span>
        )}
        <button
          type="button"
          className="primary"
          disabled={shapeKind ? trace.taps.length < tapsFor(shapeKind) : trace.points.length < (drawing.area ? 3 : 2)}
          onClick={props.onDone}
        >
          Done
        </button>
        <button type="button" onClick={props.onCancel}>
          Cancel
        </button>
        {/* Optional helpers, off unless turned on (tapping it yourself is the most precise). */}
        <span className="helpers" role="group" aria-label="Drawing helpers">
          <button
            type="button"
            aria-pressed={follow}
            aria-label={`Follow edges${follow && reading ? ' (reading photo…)' : ''}`}
            className={follow ? 'on' : ''}
            title="Follow edges: snap taps to edges in the photo and follow the roof line between them"
            onClick={props.onFollow}
          >
            🧲{follow && reading ? '…' : ''}
          </button>
          {freeRun && (
            <button
              type="button"
              aria-pressed={suggest}
              aria-label={`Suggest edges${suggest && !follow && reading ? ' (reading photo…)' : ''}`}
              className={suggest ? 'on' : ''}
              title="Suggest edges: show the roof's long straight edges as dashed lines; tap + on one to add the whole edge"
              onClick={props.onSuggest}
            >
              ✨{suggest && !follow && reading ? '…' : ''}
            </button>
          )}
        </span>
        {opts && draftNode && runStyle(draftNode) !== 'plain' && (
          <>
            <button type="button" className="style-toggle" aria-expanded={showStyle} onClick={props.onToggleStyle}>
              🎨 Style {showStyle ? '▴' : '▾'}
            </button>
            {showStyle && <LightOptions value={opts} area={drawing.area} onChange={props.onOpts} />}
          </>
        )}
      </>
  );
}

import type { Placement } from '../model/types';

/** The photo buttons for the selected item, in its details: place, draw, splice, swap ends, use the measured length. */
export function PhotoNodeActions(props: {
  placement?: Placement;
  lengthFt?: number;
  /** Drawn as a run (lights, zip cord) rather than placed as a marker. */
  drawn: boolean;
  /** Lights can also light a bush. */
  canBush: boolean;
  /** A run drawn on this photo: inline females can be spliced in. */
  canSplice: boolean;
  /** A zip cord: unplugged items close to it that "Plug in nearby" would plug in. */
  nearby?: number;
  onPlugNearby?: () => void;
  /** Lights that are outlined as a bush (net lights, wraps) rather than drawn as a run. */
  defaultArea: boolean;
  onPlace: () => void;
  onDraw: (area: boolean) => void;
  onSplice: () => void;
  onSwapEnds: () => void;
  onRemove: () => void;
  onUseLength: (ft: number) => void;
  /** A cord that no longer reaches on this photo (see WiringLine.short). */
  short?: { have: number; need: number; fix?: number };
  onFixShort: (ft: number) => void;
}) {
  const { placement, lengthFt, drawn, canBush, defaultArea, short } = props;
  const ft = lengthFt !== undefined ? Math.round(lengthFt) : undefined;
  const area = placement && placement.kind !== 'point' ? placement.kind === 'area' : defaultArea;
  return (
    <>
      {short &&
        (short.fix ? (
          <button type="button" className="danger-solid" onClick={() => props.onFixShort(short.fix!)}>
            📏 Needs ~{short.need} ft: use a {short.fix} ft cord
          </button>
        ) : (
          <span className="short-note">
            The cords here add up to {short.have} ft; this gap needs about {short.need} ft.
          </span>
        ))}
      {drawn ? (
        <>
          <button type="button" className="primary" onClick={() => props.onDraw(area)}>
            {area ? '🌳' : '✏️'} {placement && placement.kind !== 'point' ? 'Redraw on photo' : area ? 'Outline on photo' : 'Draw on photo'}
          </button>
          {!!props.nearby && (
            <button type="button" className="primary" onClick={props.onPlugNearby}>
              🔌 Plug in {props.nearby} nearby
            </button>
          )}
          {props.canSplice && (
            <button type="button" onClick={props.onSplice}>
              ✂️ Add inline female
            </button>
          )}
          {placement?.kind === 'path' && (
            <button type="button" onClick={props.onSwapEnds} title="Make the other end the plug (male) end">
              ⇄ Swap plug and end
            </button>
          )}
          {canBush && (
            <button type="button" onClick={() => props.onDraw(!area)}>
              {area ? '✏️ Draw as a run' : '🌳 Light a bush'}
            </button>
          )}
        </>
      ) : (
        <button type="button" className={placement ? '' : 'primary'} onClick={props.onPlace}>
          📍 {placement ? 'Move on photo' : 'Place on photo'}
        </button>
      )}
      {placement && (
        <button type="button" onClick={props.onRemove}>
          Remove from photo
        </button>
      )}
      {ft !== undefined && ft > 0 && (
        <button type="button" onClick={() => props.onUseLength(ft)}>
          Use ~{ft} ft as length
        </button>
      )}
    </>
  );
}

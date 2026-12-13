import { features } from '../store/backend';
import type { NodePatch } from '../model/actions';
import { inlineFemales, isRun, takesInlineFemales } from '../model/graph';
import { recolour } from '../outline/infer';
import { PALETTES, areaStyle, bulbCount, drawnAsLights, paletteOf, runStyle } from '../photo/geometry';
import { MEGA_TREE_STRANDS } from '../photo/shapes';
import { type LightOpts, LightOptions, lightOptsOf } from '../photo/LightOptions';
import type { DisplayNode, NodeKind, Status } from '../model/types';
import { NODE_KINDS, STATUSES } from '../model/types';

const KIND_NAMES: Record<NodeKind, string> = {
  outlet: 'Outlet',
  smartplug: 'Smart plug / timer',
  cord: 'Cord',
  splitter: 'Splitter / strip / stake',
  controller: 'Controller / power supply',
  enclosure: 'Tote / enclosure',
  load: 'Load',
};

interface Props {
  node: DisplayNode;
  onPatch: (patch: NodePatch) => void;
  onKind: (kind: NodeKind) => void;
  /** Its length as drawn on the photo, offered next to Length ("Use ~26 ft"). */
  fromPhoto?: { ft: number; parts?: boolean };
  /** Lights: a new look for this item (remembered for the next one of its kind). */
  onLook: (opts: LightOpts) => void;
  /** Lights of the same kind in the plan, this one included. */
  sameKindCount: number;
  /** Give all of them this look. */
  onLookAll: (opts: LightOpts) => void;
  /** Print a label for just this item. */
  onLabel?: () => void;
}

/** Text/number input that commits on blur or Enter; re-keyed when the stored value changes. */
function Field(props: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  type?: 'text' | 'number';
  wide?: boolean;
  placeholder?: string;
  multiline?: boolean;
}) {
  const { label, value, onCommit, type = 'text', wide, placeholder, multiline } = props;
  const commit = (v: string) => v !== value && onCommit(v);
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {multiline ? (
        <textarea key={value} aria-label={label} defaultValue={value} placeholder={placeholder} rows={2} onBlur={(e) => commit(e.target.value)} />
      ) : (
        <input
          key={value}
          aria-label={label}
          type={type}
          inputMode={type === 'number' ? 'decimal' : undefined}
          defaultValue={value}
          placeholder={placeholder}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          }}
        />
      )}
    </label>
  );
}

/** Where outlets usually are, one tap each (or type your own). */
export const LOCATIONS = ['Front porch', 'Back porch', 'Left side', 'Right side', 'Garage', 'Front yard', 'Backyard', 'Inside'];

/** Colours cords come in (zip cord is mostly green or white). */
const CORD_COLORS = ['green', 'white', 'black', 'brown', 'orange'];

/**
 * The females on a run. Zip cord, C9 rooflines and stake lights: inline females (− / +) and
 * the end. Mini strings, wraps, icicles and nets have one, at the end (D102); taps an older plan
 * gave one stay listed until taken off. Multi-outlet cords: their outlets along the cord.
 */
function RunSockets({ node, onPatch }: { node: DisplayNode; onPatch: (patch: NodePatch) => void }) {
  const taps = node.outputs === undefined ? 0 : inlineFemales(node);
  const end = node.endFemale !== false;
  const set = (t: number, e: boolean) => onPatch({ outputs: t + (e ? 1 : 0), endFemale: e ? undefined : false });
  const multi = node.kind === 'cord' && node.subtype === 'multi-outlet';
  const endOnly = !multi && !takesInlineFemales(node);
  if (endOnly)
    return (
      <div className="field wide run-sockets">
        <span>Females</span>
        <div className="row">
          <label className="check">
            <input type="checkbox" checked={end} onChange={(e) => set(taps, e.target.checked)} />
            Female at the end
          </label>
          {taps > 0 && (
            <span className="old-taps">
              {taps} inline from before
              <button type="button" aria-label="Take off an inline female" title="Take one off" onClick={() => set(taps - 1, end)}>
                −
              </button>
            </span>
          )}
        </div>
        <span className="muted small">One female, at the end, for the next string. To plug in more, use a splitter or the outlet before it.</span>
      </div>
    );
  const hint =
    node.kind === 'cord' && node.subtype === 'spt'
      ? 'Slide-on (vampire) females along the zip cord. Plug things into tap 1, tap 2… or the end.'
      : multi
        ? 'Outlets along the cord, then one at the end.'
        : node.category === 'pathway'
          ? 'Stake lights: females along the set if it has them, and one at the end for the next set.'
          : 'C9 rooflines: females spliced in part way along, and one at the end.';
  return (
    <div className="field wide run-sockets">
      <span>{multi ? 'Outlets on this cord' : 'Females on this run'}</span>
      <div className="row">
        <div className="stepper" role="group" aria-label={multi ? 'Outlets along the cord' : 'Inline females'}>
          <button type="button" aria-label={multi ? 'Fewer outlets' : 'Fewer inline females'} disabled={!taps} onClick={() => set(Math.max(0, taps - 1), end)}>
            −
          </button>
          <output aria-live="polite">{taps}</output>
          <button type="button" aria-label={multi ? 'More outlets' : 'More inline females'} onClick={() => set(taps + 1, end)}>
            +
          </button>
          <span className="stepper-name">{multi ? 'along' : 'inline'}</span>
        </div>
        <label className="check">
          <input type="checkbox" checked={end} onChange={(e) => set(taps, e.target.checked)} />
          {multi ? 'One at the end' : 'Female at the end'}
        </label>
      </div>
      <span className="muted small">{hint}</span>
    </div>
  );
}

/** Outlet location: common spots as chips, or anything typed. */
function LocationField({ value, onChange }: { value?: string; onChange: (v: string | undefined) => void }) {
  return (
    <div className="field wide location">
      <span id="loc-label">Location</span>
      <div className="loc-chips" role="group" aria-labelledby="loc-label">
        {LOCATIONS.map((l) => (
          <button key={l} type="button" className={`chip${value === l ? ' on' : ''}`} aria-pressed={value === l} onClick={() => onChange(value === l ? undefined : l)}>
            {l}
          </button>
        ))}
      </div>
      <input
        key={value ?? ''}
        aria-label="Location"
        defaultValue={value ?? ''}
        placeholder="Or type it: by the mailbox, garage left…"
        onBlur={(e) => e.target.value.trim() !== (value ?? '') && onChange(e.target.value.trim() || undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </div>
  );
}

const numOrUndef = (v: string): number | undefined | null => {
  const t = v.trim();
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null; // null = invalid, ignore
};

/** "Warm white · 12″ · green wire": the look in one line, on the folded section. */
function lookSummary(o: LightOpts): string {
  const pal = paletteOf(o.bulbColors);
  const name = PALETTES.find((p) => p.id === pal)?.name ?? 'Custom colors';
  return `${name} · ${o.spacingIn}″ · ${o.wireColor} wire`;
}

/**
 * Details of the selected item (D103), in one order: the basics for its kind (length, strands,
 * females; an outlet's place and GFCI), its status, then "Bulbs and look" and "More details",
 * folded. Its name is changed from the name at the top, and its actions are in the selection
 * bar's ⋯ (or a right-click): no second Name box, no second Delete.
 */
export function NodePanel({ node, onPatch, onKind, fromPhoto, onLook, sameKindCount, onLookAll, onLabel }: Props) {
  const num = (key: 'qty' | 'watts' | 'amps' | 'lengthFt' | 'outputs' | 'strands') => (v: string) => {
    const n = numOrUndef(v);
    const whole = key === 'qty' || key === 'outputs' || key === 'strands';
    if (n !== null) onPatch({ [key]: whole ? (n === undefined || (key === 'strands' && Math.round(n) === 0) ? undefined : Math.round(n)) : n });
  };
  const str = (v: number | undefined) => (v === undefined ? '' : String(v));
  const isLoad = node.kind === 'load';
  const run = isRun(node);
  const hasSockets = node.kind !== 'load' && node.kind !== 'outlet' && !run;
  const lights = drawnAsLights(node) && runStyle(node) !== 'plain';
  const look = lights ? lightOptsOf(node) : undefined;
  const loads = features().loads;

  return (
    <section className="panel" aria-label={`Details for ${node.id}`}>
      <div className="fields">
        {isLoad && <Field label="Qty" type="number" value={str(node.qty)} placeholder="1" onCommit={num('qty')} />}
        {(node.kind === 'cord' || isLoad) && <Field label="Length ft" type="number" value={str(node.lengthFt)} onCommit={num('lengthFt')} />}
        {fromPhoto && fromPhoto.ft > 0 && Math.round(fromPhoto.ft) !== node.lengthFt && (
          <button type="button" className="use-length" onClick={() => onPatch({ lengthFt: Math.round(fromPhoto.ft), lengthApprox: true })}>
            Use ~{Math.round(fromPhoto.ft)} ft as length{fromPhoto.parts ? ' (all parts)' : ''}
          </button>
        )}
        {isLoad && drawnAsLights(node) && (
          // Strands as counted at the install or planned (D86): the shopping list buys these.
          <Field label={(node.qty ?? 1) > 1 ? 'Strands each' : 'Strands'} type="number" value={str(node.strands)} placeholder={areaStyle(node) === 'fan' ? String(MEGA_TREE_STRANDS) : '?'} onCommit={num('strands')} />
        )}
        {isLoad && drawnAsLights(node) && (
          // What Qty means for a drawn run was unclear (D106).
          <p className="fields-note">Qty: how many runs like this one. Length and strands are for each.</p>
        )}
        {node.kind === 'cord' && (
          <label className="field">
            <span>Color</span>
            <select aria-label="Cord color" value={node.color ?? ''} onChange={(e) => onPatch(recolour(node, e.target.value || undefined))}>
              <option value="">Not set</option>
              {CORD_COLORS.map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </label>
        )}
        {hasSockets && <Field label="Sockets" type="number" value={str(node.outputs)} placeholder="?" onCommit={num('outputs')} />}
        {run && <RunSockets node={node} onPatch={onPatch} />}
        {node.kind === 'outlet' && (
          <>
            <LocationField value={node.location} onChange={(location) => onPatch({ location })} />
            {loads && (
              <label className="field">
                <span>Breaker</span>
                <select value={str(node.breakerAmps)} onChange={(e) => onPatch({ breakerAmps: e.target.value ? Number(e.target.value) : undefined })}>
                  <option value="">15A (default)</option>
                  <option value="15">15A</option>
                  <option value="20">20A</option>
                </select>
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={!!node.gfci} onChange={(e) => onPatch({ gfci: e.target.checked || undefined })} />
              GFCI
            </label>
          </>
        )}
      </div>

      <div className="status" role="group" aria-label="Status">
        {STATUSES.map((s: Status) => (
          <button key={s} type="button" className={node.status === s ? 'on' : ''} aria-pressed={node.status === s} onClick={() => onPatch({ status: s })}>
            {s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
        <label className="check">
          <input type="checkbox" checked={!!node.isNew} onChange={(e) => onPatch({ isNew: e.target.checked || undefined })} />
          New this year
        </label>
        {node.kind !== 'outlet' && (
          <label className="check">
            <input type="checkbox" checked={!!node.fix} onChange={(e) => onPatch({ fix: e.target.checked ? 'Needs fixing' : undefined })} />
            🔧 Needs fixing
          </label>
        )}
      </div>
      {node.fix && (
        <div className="fields">
          <Field label="What is wrong" wide value={node.fix === 'Needs fixing' ? '' : node.fix} placeholder="3 bulbs out, cut cord, cracked plug…" onCommit={(v) => onPatch({ fix: v.trim() || 'Needs fixing' })} />
        </div>
      )}

      {look && (
        <details className="more lights-section" aria-label="Lights">
          <summary>
            Bulbs and look <span className="more-sum">· {lookSummary(look)}</span>
          </summary>
          <LightOptions value={look} onChange={(patch) => onLook({ ...look, ...patch })} />
          {sameKindCount > 1 && (
            <button type="button" className="look-all" onClick={() => onLookAll(look)}>
              Use this look on all {sameKindCount} {runStyle(node) === 'c9' ? 'C9/C7 lights' : 'lights like this'}
            </button>
          )}
          {node.lengthFt !== undefined && node.lengthFt > 0 && (
            <p className="muted small">
              ≈ {bulbCount(node.lengthFt, look.spacingIn)} bulbs over {node.lengthFt} ft at {look.spacingIn}″ spacing.
            </p>
          )}
        </details>
      )}

      <details className="more">
        <summary>More details</summary>
        <div className="fields">
          <label className="field wide">
            <span>Kind</span>
            <select aria-label="Kind" value={node.kind} onChange={(e) => onKind(e.target.value as NodeKind)}>
              {NODE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_NAMES[k]}
                </option>
              ))}
            </select>
          </label>
          {node.kind !== 'outlet' && (
            <Field label="Location" wide value={node.location ?? ''} placeholder="Front porch, left of garage…" onCommit={(v) => onPatch({ location: v.trim() || undefined })} />
          )}
          {node.kind !== 'outlet' && (
            <label className="field">
              <span>Photo lengths</span>
              <select aria-label="Photo lengths use" value={node.scaleOn ?? ''} onChange={(e) => onPatch({ scaleOn: (e.target.value || undefined) as 'house' | 'yard' | undefined })}>
                <option value="">Auto (by where it is)</option>
                <option value="house">On the house</option>
                <option value="yard">In the yard</option>
              </select>
            </label>
          )}
          {node.kind !== 'outlet' && (
            <label className="field">
              <span>Story</span>
              <select aria-label="Story" value={String(node.story ?? 1)} onChange={(e) => onPatch({ story: Number(e.target.value) > 1 ? Number(e.target.value) : undefined })}>
                <option value="1">Ground / 1st floor</option>
                <option value="2">2nd story</option>
                <option value="3">3rd story</option>
              </select>
            </label>
          )}
          <Field label="Storage spot" wide value={node.storage ?? ''} placeholder="Tote 3, garage shelf…" onCommit={(v) => onPatch({ storage: v.trim() || undefined })} />
          <Field
            label="Tags (comma separated)"
            wide
            value={node.tags.join(', ')}
            placeholder="roofline, porch"
            onCommit={(v) =>
              onPatch({
                tags: [...new Set(v.split(',').map((t) => t.replace(/[[\]]/g, '').trim().toLowerCase()).filter(Boolean))],
              })
            }
          />
          <Field label="Notes (not in the outline)" wide multiline value={node.notes ?? ''} onCommit={(v) => onPatch({ notes: v.trim() || undefined })} />
          {/* Watts and amps only where the load check is on (the CRM): not in Plug & Glow (D82, D103). */}
          {loads && <Field label="Watts (optional)" type="number" value={str(node.watts)} onCommit={num('watts')} />}
          {loads && node.kind !== 'outlet' && node.kind !== 'load' && (
            <Field
              label={node.ratedAmpsApprox ? 'Rated amps (~ typical: check its label)' : 'Rated amps (from its label)'}
              type="number"
              value={str(node.ratedAmps)}
              onCommit={(v) => {
                const n = numOrUndef(v);
                // Typed in: read off this one, no longer the preset's typical value.
                if (n !== null) onPatch({ ratedAmps: n !== undefined && n > 0 ? n : undefined, ratedAmpsApprox: undefined });
              }}
            />
          )}
          {node.kind !== 'outlet' && (
            <Field label="Label text (instead of length or place)" wide value={node.labelText ?? ''} placeholder="Porch to bushes, Bin 3…" onCommit={(v) => onPatch({ labelText: v.trim() || undefined })} />
          )}
        </div>
        {node.kind !== 'outlet' && onLabel && (
          <button type="button" className="label-one" onClick={onLabel}>
            🏷 Print a label for {node.id}
          </button>
        )}
      </details>
    </section>
  );
}

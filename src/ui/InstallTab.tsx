import { useMemo, useState } from 'react';
import { type InstallStep, installSteps, takedownSteps } from '../export/installSteps';
import type { Display } from '../model/types';
import { useWakeLock } from './useWakeLock';
import type { NodePatch } from '../model/actions';
import { PackView } from './PackView';
import { tiesFor, tiesText } from '../export/ties';
import { TieDots } from './TieDots';
import { StepWhat, groupHead } from './StepTree';

export type InstallDirection = 'up' | 'down' | 'pack';

interface Props {
  display: Display;
  direction: InstallDirection;
  onDirection: (d: InstallDirection) => void;
  /** '' for everything, or a photo (view) id. */
  scope: string;
  onScope: (viewId: string) => void;
  /** Put up: installed ⇄ planned. Take down: packed ⇄ not. */
  onToggle: (step: InstallStep) => void;
  onClearPacked: () => void;
  /** Show the item: on its photo if it is on one, otherwise on the plan. */
  onShow: (id: string) => void;
  onPhotoMode: (viewId?: string) => void;
  onInstallSheet: (viewId?: string) => void;
  onPrintDiagram: () => void;
  /** Labels (and zip ties) for everything or this photo. */
  onLabels: (viewId?: string) => void;
  /** Flag an item as needing fixing (with what is wrong), or clear it. */
  onFix: (id: string, fix: string | undefined) => void;
  /** Pack: change items (bin, packed), one or many at once. */
  onPatch: (id: string, patch: NodePatch) => void;
  onPatchMany: (ids: string[], patch: NodePatch) => void;
  onPrintBins: () => void;
  /** Offer Pack (bins). Off where the host packs into its own totes (the CRM). Default on. */
  packing?: boolean;
}

/**
 * Install day and take-down day: the plug-in order as numbered steps with big boxes to tick,
 * the next one up top, for everything or one photo. Take down runs it backwards. The screen
 * stays on while this is open.
 */
export function InstallTab(p: Props) {
  const views = p.display.views ?? [];
  const scope = views.some((v) => v.id === p.scope) ? p.scope : '';
  const up = p.direction === 'up';
  const steps = useMemo(
    () => (up ? installSteps(p.display, { viewId: scope || undefined }) : takedownSteps(p.display, { viewId: scope || undefined })),
    [p.display, up, scope],
  );
  const [hideDone, setHideDone] = useState(false);
  const awake = useWakeLock(true);
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const shown = hideDone ? steps.filter((s) => !s.done) : steps;
  const word = up ? 'up' : 'packed';

  return (
    <div className="install-tab">
      <div className="it-bar">
        <div className="seg" role="group" aria-label="Install or take down">
          <button type="button" aria-pressed={up} className={up ? 'on' : ''} onClick={() => p.onDirection('up')}>
            Put up
          </button>
          <button type="button" aria-pressed={p.direction === 'down'} className={p.direction === 'down' ? 'on' : ''} onClick={() => p.onDirection('down')}>
            Take down
          </button>
          {p.packing !== false && (
            <button type="button" aria-pressed={p.direction === 'pack'} className={p.direction === 'pack' ? 'on' : ''} onClick={() => p.onDirection('pack')}>
              Pack
            </button>
          )}
        </div>
        {views.length > 0 && p.direction !== 'pack' && (
          <select aria-label="Which photo" value={scope} onChange={(e) => p.onScope(e.target.value)}>
            <option value="">Everything</option>
            {views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
        {p.direction !== 'pack' && (
          <span className="it-total" role="status">
            {done} of {steps.length} {word}
          </span>
        )}
      </div>
      {p.direction === 'pack' && p.packing !== false ? (
        <PackView display={p.display} onPatch={p.onPatch} onPatchMany={p.onPatchMany} onPrintBins={p.onPrintBins} onShow={p.onShow} />
      ) : (
        <>
        <div className="it-progress" aria-hidden="true">
          <div style={{ width: `${steps.length ? (100 * done) / steps.length : 0}%` }} />
        </div>

        {next ? (
          <section className="it-next" aria-label="Next step">
            <span className="it-next-label">Next</span>
            <p>
              <b>{next.n}.</b> <TieDots ties={tiesFor(p.display, next.id)} trailing decorative={!up} />{next.text}
            </p>
            <div className="it-next-actions">
              <button type="button" className="primary big" onClick={() => p.onToggle(next)}>
                ✓ {next.name || next.id} {up ? 'is up' : 'is packed'}
              </button>
              <button type="button" onClick={() => p.onShow(next.id)} aria-label={`Show ${next.id}`}>
                ⌖ Show
              </button>
            </div>
          </section>
        ) : (
          steps.length > 0 && <p className="it-done">{up ? (steps.some(s => s.loose) ? 'All boxes checked. Review items without a connection.' : 'Everything is up. 🎉') : 'Everything is packed away. 📦'}</p>
        )}

        <div className="it-tools">
          {up && views.length > 0 && (
            <button type="button" aria-label="Tick off on the photo" onClick={() => p.onPhotoMode(scope || undefined)}>
              ✅ <span className="wide-only">Tick off on the photo</span>
              <span className="narrow-only">On photo</span>
            </button>
          )}
          <button type="button" aria-label="Install sheet" onClick={() => p.onInstallSheet(scope || undefined)}>
            🖨 <span className="wide-only">Install sheet</span>
            <span className="narrow-only">Sheet</span>
          </button>
          <button type="button" aria-label="Plan diagram" onClick={p.onPrintDiagram}>
            🖨 <span className="wide-only">Plan diagram</span>
            <span className="narrow-only">Diagram</span>
          </button>
          <button type="button" onClick={() => p.onLabels(scope || undefined)}>
            🏷 Labels
          </button>
          {!up && done > 0 && (
            <button type="button" onClick={p.onClearPacked}>
              Clear packed
            </button>
          )}
          <label className="check">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
            Hide done
          </label>
        </div>

        {steps.length === 0 ? (
          <p className="muted">Nothing to {up ? 'put up' : 'take down'} yet. Add items on the Photo or Plan tab.</p>
        ) : (
          <ol className="it-steps tree" aria-label={up ? 'Steps to put it up' : 'Steps to take it down'}>
            {shown.flatMap((s, i) => {
              const fix = p.display.nodes[s.id]?.fix;
              const outlet = p.display.nodes[s.id]?.kind === 'outlet';
              // As on the tote page (D96): a tree, names first, one line a step; the sentence is
              // what a screen reader hears, and the box's name.
              const head = groupHead(p.display, s, shown[i - 1], !up, shown.slice(0, i).some((o) => p.display.nodes[o.group]?.kind !== 'outlet'));
              return [
                ...(head ? [head] : []),
                <li key={s.id} data-id={s.id} className={`${s.done ? 'done' : ''}${s === next ? ' next' : ''}${fix ? ' fix' : ''}${outlet ? ' outlet' : ''}`}>
                  <div className="it-main">
                    <label className="it-step">
                      <input type="checkbox" checked={s.done} onChange={() => p.onToggle(s)} />
                      <span className="sr-only">
                        {s.n}. {s.text}
                        {up && !outlet && tiesFor(p.display, s.id) ? ` Marked with ${tiesText(tiesFor(p.display, s.id)!)}.` : ''}
                      </span>
                      <span className="it-row" aria-hidden="true">
                        <b className="step-n">{s.n}</b>
                        <StepWhat display={p.display} step={s} takedown={!up} />
                      </span>
                    </label>
                    {fix && up && <span className="it-fix-note">🔧 {fix}</span>}
                    {fix && !up && (
                      <input
                        key={fix}
                        className="it-fix-input"
                        aria-label={`What is wrong with ${s.id}`}
                        placeholder="What is wrong? 3 bulbs out, cut cord…"
                        defaultValue={fix === 'Needs fixing' ? '' : fix}
                        onBlur={(e) => p.onFix(s.id, e.target.value.trim() || 'Needs fixing')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        }}
                      />
                    )}
                  </div>
                  {!up && (
                    <button
                      type="button"
                      className={`it-show it-fix${fix ? ' on' : ''}`}
                      aria-pressed={!!fix}
                      onClick={() => p.onFix(s.id, fix ? undefined : 'Needs fixing')}
                      aria-label={`Needs fixing: ${s.id}`}
                      title="Needs fixing or replacing: it goes on next year's shopping list"
                    >
                      🔧<span className="wide-only"> Fix</span>
                    </button>
                  )}
                  {/* Icon-only rows were a guess on a computer (D106); a phone keeps them small. */}
                  <button type="button" className="it-show" onClick={() => p.onShow(s.id)} aria-label={`Show ${s.id}`}>
                    ⌖<span className="wide-only"> Show</span>
                  </button>
                </li>,
              ];
            })}
          </ol>
        )}
        <p className="muted small">
          {up ? 'From the wall outwards. ' : 'From the far end back to the wall. '}
          {awake ? 'The screen stays on while this is open.' : ''}
        </p>
        </>
      )}
    </div>
  );
}

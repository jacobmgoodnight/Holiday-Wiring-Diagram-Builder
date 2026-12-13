import { useState } from 'react';
import { type GearItem, type PlanRef, gearList, gearSummary } from '../model/gear';
import { Sheet } from './Sheet';

interface Props {
  plans: PlanRef[];
  /** Give this plan's item the next free number (it no longer means the other thing). */
  onRenumber: (planId: string, id: string) => void;
  /** Make this plan's item match another plan's (same thing, same number). */
  onMatch: (fromPlanId: string, toPlanId: string, id: string) => void;
  onClose: () => void;
}

const GROUPS: [string, string][] = [
  ['C', 'Cords'],
  ['S', 'Splitters'],
  ['K', 'Smart plugs'],
  ['P', 'Timers and controllers'],
  ['T', 'Boxes and enclosures'],
];

/**
 * Your gear across plans: every cord, splitter, smart plug and timer by number, and which
 * plans use it. The same number should mean the same thing everywhere (one label for years);
 * where two plans disagree, renumber one or make them match.
 */
export function GearSheet({ plans, onRenumber, onMatch, onClose }: Props) {
  const list = gearList(plans);
  const clashes = list.filter((g) => g.clash);
  const [onlyClashes, setOnlyClashes] = useState(clashes.length > 0);
  const shown = onlyClashes ? clashes : list;
  // With one plan, every row would repeat its name (D106).
  const manyPlans = new Set(list.flatMap((g) => g.uses.map((u) => u.planId))).size > 1;

  const row = (g: GearItem) => {
    const first = g.uses[0];
    return (
      <li key={g.id} className={`gear-row${g.clash ? ' clash' : ''}`}>
        <div className="sl-row">
          <span className="sl-item">
            <b className="dn-id">{g.id}</b> {gearSummary(first.node)}
          </span>
          {manyPlans && <span className="gear-plans">{g.uses.map((u) => u.planTitle).join(' · ')}</span>}
        </div>
        {g.clash && (
          <div className="gear-clash">
            <p>
              <b>{g.id}</b> means different things:
            </p>
            <ul>
              {g.uses.map((u) => (
                <li key={u.planId}>
                  <span>
                    {u.planTitle}: <b>{gearSummary(u.node)}</b>
                  </span>
                  {u !== first && (
                    <span className="gear-fix">
                      <button type="button" onClick={() => onRenumber(u.planId, g.id)}>
                        Give it a new number in {u.planTitle}
                      </button>
                      <button type="button" onClick={() => onMatch(first.planId, u.planId, g.id)}>
                        Same as {first.planTitle}
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </li>
    );
  };

  return (
    <Sheet title="Your gear across plans" onClose={onClose} className="gear-sheet">
      <p className="muted small">
        Cords, splitters, smart plugs and timers, controllers and totes keep their number in every plan, so one label works for Christmas and Halloween, year after year. New
        ones get a number no plan has used. Example plans are left out.
      </p>
      {clashes.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={onlyClashes} onChange={(e) => setOnlyClashes(e.target.checked)} />
          Only clashes: same number, different item ({clashes.length})
        </label>
      )}
      {GROUPS.map(([prefix, title]) => {
        const items = shown.filter((g) => g.id[0] === prefix);
        if (!items.length) return null;
        return (
          <section key={prefix} className="shopping-section" aria-label={title}>
            <h3>{title}</h3>
            <ul>{items.map(row)}</ul>
          </section>
        );
      })}
      {!shown.length && <p className="muted">{list.length ? 'No clashes: every number means one thing.' : 'No gear in your plans yet.'}</p>}
    </Sheet>
  );
}

/**
 * The plug-in order as a tree (D91), shared by the install sheet and the CRM's bin sheet (D94).
 */
import type { ReactNode } from 'react';
import { bulbTally, lengthOf } from '../export/takeoff';
import type { InstallStep } from '../export/installSteps';
import { storyName, tieName, tiesFor, tiesText } from '../export/ties';
import type { Display } from '../model/types';
import { TieDots } from './TieDots';

export function fieldSize(display: Display, id: string) {
  const n = display.nodes[id];
  if (!n || n.kind === 'outlet') return '';
  const len = lengthOf(display,n);
  const {bulbs,approx} = bulbTally({...display,nodes:{[id]:n}});
  return [len && n.lengthFt === undefined ? '~'+Math.round(len.ft)+' ft' : '', bulbs ? (approx?'~':'')+bulbs+' bulbs' : ''].filter(Boolean).join(' · ');
}

/** Where a step's item goes, short: "into the end", "tap 2", "GFCI", "2nd story". */
export function stepDetail(display: Display, s: InstallStep, takedown: boolean): string[] {
  const n = display.nodes[s.id];
  const out: string[] = [];
  if (n.kind === 'outlet') {
    if (n.location) out.push(n.location);
    if (n.gfci) out.push('GFCI');
  }
  if (s.port) out.push(s.port === 'end' ? 'its end' : /^[A-Z]+$/.test(s.port) ? `by ${s.port}` : s.port);
  if (n.story && n.story >= 2) out.push(`${storyName(n.story)} story`);
  if (takedown) {
    const ties = tiesFor(display, s.id);
    if (ties) out.push(`add ${tiesText(ties)}${n.kind === 'cord' ? ' at each end' : ''}${(n.qty ?? 1) > 1 ? ' per copy' : ''}`);
    if (n.storage?.trim()) out.push(`→ ${n.storage.trim()}`);
  }
  return out;
}

/**
 * One step's row text, as on the tote page: indented under what it plugs into ("└"), its name
 * in bold, its code small, then where it goes ("its end", "tap 2"). Visual only: the caller
 * gives screen readers the sentence (D91; also the Install tab's list, D96).
 */
export function StepWhat({ display, step: s, takedown }: { display: Display; step: InstallStep; takedown: boolean }) {
  const outlet = display.nodes[s.id]?.kind === 'outlet';
  const ties = tiesFor(display, s.id);
  const detail = stepDetail(display, s, takedown);
  const size = fieldSize(display,s.id);
  if (size) detail.push(size);
  if (!takedown && display.nodes[s.id]?.storage) detail.push('From '+display.nodes[s.id].storage);
  // Under its outlet heading when taking down, so one level less.
  const level = Math.max(0, s.depth - (takedown ? 1 : 0));
  return (
    <span className="what" style={level ? { paddingLeft: `${Math.min(level, 6) * 0.8 + 1}em`, textIndent: '-1em' } : undefined}>
      {level > 0 && <span className="elbow">└</span>}
      <TieDots ties={outlet ? undefined : ties} trailing decorative />
      <span className="nm">{s.name || s.id}</span>
      {s.name && <> <span className="code">{s.id}</span></>}
      {outlet && ties?.color && <span className="code"> · {tieName(ties.color).toLowerCase()} ties</span>}
      {detail.length > 0 && <span className="detail"> · {detail.join(' · ')}</span>}
    </span>
  );
}

/**
 * The heading before a step, when it starts a new group: taking down, the outlet it hangs off
 * (outlets stay up, so they are not steps); always, one "Not plugged in yet" before the loose
 * things at the end. `loose` says whether that heading was already given.
 */
export function groupHead(display: Display, s: InstallStep, prev: InstallStep | undefined, takedown: boolean, loose: boolean): ReactNode {
  if (prev && prev.group === s.group) return null;
  const head = display.nodes[s.group];
  if (head?.kind !== 'outlet') return loose ? null : <li key={`h:${s.group}`} className="head" aria-hidden="true">Not plugged in yet in the plan</li>;
  if (!takedown) return null;
  const ties = tiesFor(display, head.id);
  return (
    <li key={`h:${s.group}`} className="head outlet" aria-hidden="true">
      <span className="nm">{head.label.trim() || head.id}</span> <span className="code">{head.id}</span>
      {ties?.color && <span className="code"> · {tieName(ties.color).toLowerCase()} ties</span>}
    </li>
  );
}

/**
 * The steps as a tree, outlet by outlet: each thing under what it plugs into, its name first
 * and its code small, the number matching its badge on the photo. A screen reader hears the
 * whole sentence ("3. Plug C9 roofline run (L01) into Green cord (C01)."). Taking down, the
 * outlets are not steps (they stay), so each group gets its outlet as a heading.
 */
export function StepTree({ display, steps, takedown }: { display: Display; steps: InstallStep[]; takedown: boolean }) {
  const rows: ReactNode[] = [];
  let loose = false;
  steps.forEach((s, i) => {
    const outlet = display.nodes[s.id].kind === 'outlet';
    const head = groupHead(display, s, steps[i - 1], takedown, loose);
    if (head) rows.push(head);
    // Things not plugged in yet come last, under one heading.
    if (display.nodes[s.group]?.kind !== 'outlet') loose = true;
    rows.push(
      <li key={s.id} className={`${s.done ? 'done' : ''}${outlet ? ' outlet' : ''}${s.loose ? ' loose' : ''}`} data-id={s.id}>
        <span className="sr-only">
          {s.n}. {s.text}
          {s.done ? ' (done)' : ''}
        </span>
        <span className="row" aria-hidden="true">
          <span className="box">{s.done ? '☑' : '☐'}</span>
          <b className="step-n">{s.n}</b>
          <StepWhat display={display} step={s} takedown={takedown} />
          {display.nodes[s.id].fix && <strong className="step-repair"> · Repair: {display.nodes[s.id].fix}</strong>}
        </span>
      </li>,
    );
  });
  return (
    <section className={`install-steps tree${steps.length > 24 ? ' many' : ''}`} aria-label="Steps">
      <h2>{takedown ? 'Take down, in this order' : 'Plug in, in this order'}</h2>
      {steps.length ? <ol>{rows}</ol> : <p className="muted">Nothing to {takedown ? 'take down' : 'install'} yet.</p>}
    </section>
  );
}

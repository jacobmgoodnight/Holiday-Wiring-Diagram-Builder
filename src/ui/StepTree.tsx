/**
 * The plug-in order as a tree (D91), shared by the install sheet and the CRM's bin sheet (D94).
 */
import type { ReactNode } from 'react';
import type { InstallStep } from '../export/installSteps';
import { storyName, tieName, tiesFor, tiesText } from '../export/ties';
import type { Display } from '../model/types';
import { TieDots } from './TieDots';

/** Where a step's item goes, short: "into the end", "tap 2", "GFCI", "2nd story". */
function stepDetail(display: Display, s: InstallStep, takedown: boolean): string[] {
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
    if (ties) out.push(`add ${tiesText(ties)}${n.kind === 'cord' ? ' at each end' : ''}`);
    if (n.storage?.trim()) out.push(`→ ${n.storage.trim()}`);
  }
  return out;
}

/**
 * The steps as a tree, outlet by outlet: each thing under what it plugs into, its name first
 * and its code small, the number matching its badge on the photo. A screen reader hears the
 * whole sentence ("3. Plug C9 roofline run (L01) into Green cord (C01)."). Taking down, the
 * outlets are not steps (they stay), so each group gets its outlet as a heading.
 */
export function StepTree({ display, steps, takedown }: { display: Display; steps: InstallStep[]; takedown: boolean }) {
  const rows: ReactNode[] = [];
  let group: string | undefined;
  let loose = false;
  for (const s of steps) {
    const n = display.nodes[s.id];
    const outlet = n.kind === 'outlet';
    if (s.group !== group) {
      group = s.group;
      const head = display.nodes[s.group];
      // Things not plugged in yet come last, under one heading.
      if (head?.kind !== 'outlet') {
        if (!loose) rows.push(<li key={`h:${s.group}`} className="head" aria-hidden="true">Not plugged in yet in the plan</li>);
        loose = true;
      } else if (takedown) {
        const ties = tiesFor(display, head.id);
        rows.push(
          <li key={`h:${s.group}`} className="head outlet" aria-hidden="true">
            <span className="nm">{head.label.trim() || head.id}</span> <span className="code">{head.id}</span>
            {ties?.color && <span className="code"> · {tieName(ties.color).toLowerCase()} ties</span>}
          </li>,
        );
      }
    }
    const ties = tiesFor(display, s.id);
    const detail = stepDetail(display, s, takedown);
    // Under its outlet heading when taking down, so one level less.
    const level = Math.max(0, s.depth - (takedown ? 1 : 0));
    rows.push(
      <li key={s.id} className={`${s.done ? 'done' : ''}${outlet ? ' outlet' : ''}${s.loose ? ' loose' : ''}`} data-id={s.id}>
        <span className="sr-only">
          {s.n}. {s.text}
          {s.done ? ' (done)' : ''}
        </span>
        <span className="row" aria-hidden="true">
          <span className="box">{s.done ? '☑' : '☐'}</span>
          <b className="step-n">{s.n}</b>
          <span className="what" style={level ? { paddingLeft: `${Math.min(level, 6) * 0.8 + 1}em`, textIndent: '-1em' } : undefined}>
            {level > 0 && <span className="elbow">└</span>}
            <TieDots ties={outlet ? undefined : ties} trailing decorative />
            <span className="nm">{s.name || s.id}</span>
            {s.name && <> <span className="code">{s.id}</span></>}
            {outlet && ties?.color && <span className="code"> · {tieName(ties.color).toLowerCase()} ties</span>}
            {detail.length > 0 && <span className="detail"> · {detail.join(' · ')}</span>}
          </span>
        </span>
      </li>,
    );
  }
  return (
    <section className={`install-steps tree${steps.length > 24 ? ' many' : ''}`} aria-label="Steps">
      <h2>{takedown ? 'Take down, in this order' : 'Plug in, in this order'}</h2>
      {steps.length ? <ol>{rows}</ol> : <p className="muted">Nothing to {takedown ? 'take down' : 'install'} yet.</p>}
    </section>
  );
}

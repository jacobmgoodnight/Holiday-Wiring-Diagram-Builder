/**
 * Install steps (pure): the plug-in order, outlet by outlet, in plain sentences, for the
 * install sheet and install mode. "Start at O01 Outlet (Front porch)", "Plug C01 Green
 * extension cord 40 ft into O01", "Plug L02 C9 roofline run into L01's end female"…
 */
import { clusterMembers } from '../diagram/layout';
import { homeLink } from '../model/actions';
import { isRun, socketLabels } from '../model/graph';
import type { Display, DisplayNode } from '../model/types';
import { photoItems } from './takeoff';
import { storyName, tiesFor, tiesText } from './ties';

export interface InstallStep {
  /** 1, 2, 3… in order. */
  n: number;
  id: string;
  /** "Plug L02 C9 roofline run into L01's end female." */
  text: string;
  /** The item is on the photo the steps are for (it gets a numbered badge there). */
  onPhoto: boolean;
  /** Installed (or checked) already. */
  done: boolean;
}

/** "C01 Green extension cord 40 ft": ID, name, and length when the name does not say it. */
export function itemName(n: DisplayNode): string {
  const len = n.lengthFt !== undefined && !/\d\s*(ft|feet|')/i.test(n.label) ? ` ${n.lengthApprox ? '~' : ''}${Math.round(n.lengthFt)} ft` : '';
  return `${n.id} ${n.label || '(no name)'}${len}`;
}

/** Where something plugs in, in words: "O01", "L01's end female", "C03 tap 2", "S01 socket 2". */
function intoText(display: Display, id: string): string | undefined {
  const home = homeLink(display, id);
  if (!home) return undefined;
  if (home.kind === 'signal') return `${home.from} (${home.signalType?.toUpperCase() ?? 'signal'})`;
  const parent = display.nodes[home.from];
  const port = socketLabels(display, home.from).get(home.id);
  // Any receptacle of a wall outlet will do; sockets on gear and runs matter.
  if (!port || parent?.kind === 'outlet') return home.from;
  if (isRun(parent)) return port === 'end' ? `${home.from}'s end female` : `${home.from} ${port.replace(/^tap(\d+)$/, 'tap $1')}`;
  if (/^\d+$/.test(port)) return `${home.from} socket ${port}`;
  return `${home.from} ${port}`;
}

/** "… into C01 (2nd story)." for things that go up high. */
function withStory(text: string, n: DisplayNode): string {
  return n.story && n.story >= 2 ? text.replace(/\.$/, ` (${storyName(n.story)} story).`) : text;
}

export function installSteps(display: Display, opts: { viewId?: string } = {}): InstallStep[] {
  const only = opts.viewId ? photoItems(display, opts.viewId) : undefined;
  const steps: InstallStep[] = [];
  const loose: string[] = [];
  for (const g of clusterMembers(display)) {
    for (const id of g.members) {
      const n = display.nodes[id];
      if (!n || n.retired || (only && !only.has(id))) continue;
      const into = intoText(display, id);
      let text: string;
      if (n.kind === 'outlet') {
        const where = [n.location, n.gfci ? 'GFCI' : ''].filter(Boolean).join(', ');
        text = `Start at ${itemName(n)}${where ? ` (${where})` : ''}.`;
      } else if (into) {
        const home = homeLink(display, id);
        text = home?.kind === 'signal' ? `Connect ${itemName(n)} to ${into}.` : `Plug ${itemName(n)} into ${into}.`;
      } else {
        loose.push(id);
        continue;
      }
      steps.push({ n: 0, id, text: withStory(text, n), onPhoto: !!(opts.viewId && n.placements?.[opts.viewId]), done: n.status !== 'planned' });
    }
  }
  // Not plugged in yet: listed last so nothing is forgotten.
  for (const id of loose) {
    const n = display.nodes[id];
    steps.push({ n: 0, id, text: withStory(`Put up ${itemName(n)} (not plugged in yet in the plan).`, n), onPhoto: !!(opts.viewId && n.placements?.[opts.viewId]), done: n.status !== 'planned' });
  }
  return steps.map((s, i) => ({ ...s, n: i + 1 }));
}

/**
 * " Add 2 red ties at the plug." when zip-tie marks are on (D50, D80): the ties go on as it
 * comes down, just behind the male plug, where they sit hidden at the outlet or connection next
 * year; the colour says which outlet and the count which story. Cords are labelled at both
 * ends, so their ties go on both ends too.
 */
function tieNote(display: Display, n: DisplayNode): string {
  const ties = tiesFor(display, n.id);
  return ties ? ` Add ${tiesText(ties)}${n.kind === 'cord' ? ' at each end' : ' at the plug'}.` : '';
}

/**
 * Take-down steps: the install steps backwards, so things come down from the far end back
 * to the wall. Outlets stay. "Unplug L05 Wreath from C01 tap 2. Add 1 red tie at the plug. Store in Bin 3."
 * `done` means packed.
 */
export function takedownSteps(display: Display, opts: { viewId?: string } = {}): InstallStep[] {
  const out: InstallStep[] = [];
  for (const s of [...installSteps(display, opts)].reverse()) {
    const n = display.nodes[s.id];
    if (n.kind === 'outlet') continue;
    const into = intoText(display, s.id);
    const home = homeLink(display, s.id);
    const what = into ? (home?.kind === 'signal' ? `Disconnect ${itemName(n)} from ${into}` : `Unplug ${itemName(n)} from ${into}`) : `Take down ${itemName(n)}`;
    out.push({ ...s, text: `${withStory(`${what}.`, n)}${tieNote(display, n)}${n.storage ? ` Store in ${n.storage}.` : ''}`, done: !!n.packed });
  }
  return out.map((s, i) => ({ ...s, n: i + 1 }));
}

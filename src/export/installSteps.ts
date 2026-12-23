/**
 * Install steps (pure): the plug-in order, outlet by outlet, in plain sentences, for the
 * install sheet and install mode. Names first, the item's code after it in brackets (D91):
 * "Start at Porch outlet (O01, Front porch)", "Plug Green cord 40 ft (C01) into Porch outlet
 * (O01)", "Plug C9 garage run (L02) into the end of C9 roofline run (L01)"… Each step also
 * says where it sits in the tree (depth, what it plugs into, which socket), for the tote page.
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
  /** "Plug C9 garage run (L02) into the end of C9 roofline run (L01)." */
  text: string;
  /** The item is on the photo the steps are for (it gets a numbered badge there). */
  onPhoto: boolean;
  /** Installed (or checked) already. */
  done: boolean;
  /** "C9 garage run 25 ft": the name (and length), without the code. Empty when it has no name. */
  name: string;
  /** 0 for an outlet, 1 for what plugs into it, 2 for what plugs into that… */
  depth: number;
  /** What it plugs into (or is connected to), when it does. */
  parentId?: string;
  /**
   * Where on that it goes, short: "end", "tap 2", "socket 2", "DMX". Absent for an outlet's
   * receptacles (any will do) and a cord's only female.
   */
  port?: string;
  /** Not plugged into anything in the plan yet (listed last). */
  loose?: boolean;
  /** The outlet it all hangs off (or the unplugged item heading its group): for headings. */
  group: string;
}

const lengthOf = (n: DisplayNode) =>
  n.lengthFt !== undefined && !/\d\s*(ft|feet|')/i.test(n.label) ? `${n.lengthApprox ? '~' : ''}${Math.round(n.lengthFt)} ft` : '';

/** Quantity is independent of length and ties per plug. */
export function quantitySuffix(n: DisplayNode): string {
  return (n.qty ?? 1) > 1 ? ' ×' + n.qty : '';
}

/** "C01 Green extension cord 40 ft": ID, name, and length when the name does not say it. */
export function itemName(n: DisplayNode): string {
  const len = lengthOf(n);
  return `${n.id} ${n.label || '(no name)'}${len ? ` ${len}` : ''}${quantitySuffix(n)}`;
}

/** "Green extension cord 40 ft": the name and length, without the code. */
export function plainName(n: DisplayNode): string {
  const len = lengthOf(n);
  return [n.label.trim(), len].filter(Boolean).join(' ') + quantitySuffix(n);
}

/**
 * "Green extension cord 40 ft (C01)": the name first, its code in brackets with anything else
 * worth saying ("2nd story"). An item with no name is just its code.
 */
export function namedItem(n: DisplayNode, extra: string[] = []): string {
  const name = plainName(n);
  const story = n.story && n.story >= 2 ? `${storyName(n.story)} story` : '';
  const more = [story, ...extra].filter(Boolean);
  if (!name) return more.length ? `${n.id} (${more.join(', ')})` : n.id;
  return `${name} (${[n.id, ...more].join(', ')})`;
}

/** The thing something plugs into, named: "C9 roofline run (L01)" (no length, no story). */
function refName(display: Display, id: string): string {
  const n = display.nodes[id];
  const name = n?.label.trim();
  return name ? `${name} (${id})` : id;
}

/** Where something plugs in: what into, and which socket on it ("end", "tap 2", "socket 2"). */
function plugPlace(display: Display, id: string): { parentId: string; port?: string; signal: boolean } | undefined {
  const home = homeLink(display, id);
  if (!home) return undefined;
  if (home.kind === 'signal') return { parentId: home.from, port: home.signalType?.toUpperCase() ?? 'signal', signal: true };
  const parent = display.nodes[home.from];
  const port = socketLabels(display, home.from).get(home.id);
  // Any receptacle of a wall outlet will do; sockets on gear and runs matter.
  if (!port || parent?.kind === 'outlet') return { parentId: home.from, signal: false };
  if (isRun(parent)) return { parentId: home.from, port: port.replace(/^tap(\d+)$/, 'tap $1'), signal: false };
  if (/^\d+$/.test(port)) return { parentId: home.from, port: `socket ${port}`, signal: false };
  return { parentId: home.from, port, signal: false };
}

/** "the end of C9 roofline run (L01)", "tap 2 of Zip cord (C02)", "Controller (P01) by DMX". */
function intoText(display: Display, id: string): string | undefined {
  const at = plugPlace(display, id);
  if (!at) return undefined;
  const ref = refName(display, at.parentId);
  if (at.signal) return `${ref} by ${at.port}`;
  if (!at.port) return ref;
  return `${at.port === 'end' ? 'the end' : at.port} of ${ref}`;
}

export function installSteps(display: Display, opts: { viewId?: string } = {}): InstallStep[] {
  const only = opts.viewId ? photoItems(display, opts.viewId) : undefined;
  const steps: InstallStep[] = [];
  const depth = new Map<string, number>();
  const onPhoto = (n: DisplayNode) => !!(opts.viewId && n.placements?.[opts.viewId]);
  const emit = (g: { root: string; members: string[] }) => {
    for (const id of g.members) {
      const n = display.nodes[id];
      if (!n || n.retired || (only && !only.has(id))) continue;
      const at = plugPlace(display, id);
      const base = { n: 0, id, onPhoto: onPhoto(n), done: n.status !== 'planned', name: plainName(n), group: g.root };
      if (n.kind === 'outlet') {
        const where = [n.location ?? '', n.gfci ? 'GFCI' : ''].filter(Boolean);
        depth.set(id, 0);
        steps.push({ ...base, text: `Start at ${namedItem(n, where)}.`, depth: 0 });
      } else if (at) {
        const d = (depth.get(at.parentId) ?? 0) + 1;
        depth.set(id, d);
        const text = at.signal ? `Connect ${namedItem(n)} to ${intoText(display, id)}.` : `Plug ${namedItem(n)} into ${intoText(display, id)}.`;
        steps.push({ ...base, text, depth: d, parentId: at.parentId, ...(at.port ? { port: at.port } : {}) });
      } else {
        depth.set(id, 0);
        steps.push({ ...base, text: `Put up ${namedItem(n)}: not plugged in yet in the plan.`, depth: 0, loose: true });
      }
    }
  };
  // Not plugged in yet (and whatever plugs into it): listed last so nothing is forgotten.
  const later: { root: string; members: string[] }[] = [];
  for (const g of clusterMembers(display)) {
    const root = display.nodes[g.root];
    if (root && root.kind !== 'outlet' && !plugPlace(display, g.root)) later.push(g);
    else emit(g);
  }
  later.forEach(emit);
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
  return ties ? ` Add ${tiesText(ties)}${n.kind === 'cord' ? ' at each end' : ' at the plug'}${quantitySuffix(n) ? ' per copy' : ''}.` : '';
}

/**
 * Take-down steps: the install steps backwards, so things come down from the far end back
 * to the wall. Outlets stay. "Unplug Wreath (L05) from tap 2 of Zip cord (C01). Add 1 red tie
 * at the plug. Store in Bin 3." `done` means packed.
 */
export function takedownSteps(display: Display, opts: { viewId?: string } = {}): InstallStep[] {
  const out: InstallStep[] = [];
  for (const s of [...installSteps(display, opts)].reverse()) {
    const n = display.nodes[s.id];
    if (n.kind === 'outlet') continue;
    const at = plugPlace(display, s.id);
    const what = at ? `${at.signal ? 'Disconnect' : 'Unplug'} ${namedItem(n)} from ${intoText(display, s.id)}` : `Take down ${namedItem(n)}`;
    out.push({ ...s, text: `${what}.${tieNote(display, n)}${n.storage ? ` Store in ${n.storage}.` : ''}`, done: !!n.packed });
  }
  return out.map((s, i) => ({ ...s, n: i + 1 }));
}

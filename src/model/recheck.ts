import { homeLink, subtreeIds } from './actions';
import { socketLabels } from './graph';
import type { Display } from './types';
import { takeoff } from '../export/takeoff';

function feed(d: Display, id: string) {
  const link = homeLink(d, id);
  if (!link) return '';
  const port = link.kind === 'power' ? socketLabels(d, link.from).get(link.id) : link.signalType;
  return JSON.stringify([link.kind, link.from, port]);
}

/** After a move, only the affected branch must be checked again. Also handles text edits. */
export function reconcileEdits(before: Display, next: Display): Display {
  const reset = new Set<string>();
  if (Object.values(before.nodes).some(n => n.status !== 'planned')) {
    for (const id of Object.keys(next.nodes)) {
      if (before.nodes[id] && feed(before, id) !== feed(next, id)) {
        for (const child of subtreeIds(next, id)) reset.add(child);
      }
    }
  }
  let result = next;
  for (const id of reset) {
    const n = next.nodes[id];
    if (!n || n.status === 'planned') continue;
    if (result === next) result = { ...next, nodes: { ...next.nodes } };
    result.nodes[id] = { ...n, status: 'planned' };
  }
  // Legacy plans only stored checkmarks. Capture their quantity before it changes.
  if (Object.keys(before.bought ?? {}).some(k => before.bought?.[k] && next.bought?.[k] && !next.purchased?.[k])) {
    const purchased = { ...next.purchased };
    for (const line of takeoff(before).flatMap(s => s.lines)) {
      if (line.key && line.buy && before.bought?.[line.key] && next.bought?.[line.key]) purchased[line.key] ??= line.buy;
    }
    result = { ...result, purchased };
  }
  return result;
}

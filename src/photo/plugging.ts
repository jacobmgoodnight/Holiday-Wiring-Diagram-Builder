/**
 * Plugging things in from the photo (pure): what a picked preset does on the photo, how a plug-in
 * is made there (an extension cord when it does not reach; a female on a zip cord where the item
 * is nearest), and what the app says afterwards.
 */
import { type ActionResult, type Target, replug } from '../model/actions';
import { spliceable } from '../model/graph';
import type { Display, PhotoView } from '../model/types';
import type { Preset } from '../presets/presets';
import { CORD_REACH_FT, plugIntoCord, plugOnPhoto } from './actions';
import { drawnAsLights, drawnAsRun, drawsAsArea } from './geometry';
import type { PhotoIntent } from './intent';

/** What a picked preset does on the photo: a light item is drawn (a bush outlined), anything else placed. */
export function photoIntentFor(p: Preset, target?: Target): PhotoIntent {
  return drawnAsRun(p)
    ? { type: 'draw', presetId: p.id, name: p.name, target, area: drawnAsLights(p) && drawsAsArea(p) }
    : { type: 'place', presetId: p.id, name: p.name, target };
}

/** A plug-in made on the photo: it may have added a cord, or a female on a zip cord. */
export type PlugResult = ActionResult & { cordId?: string; cordFt?: number; port?: string; spliced?: boolean };

/**
 * Plug `childId` into `target` (on the photo when there is one: adding an extension cord when a
 * strand does not reach). Into a zip cord with no female named, a female goes where the item is nearest.
 */
export function plugHere(d: Display, view: PhotoView | undefined, childId: string, target: Target, opts: { autoCord: boolean; isNew?: boolean }): PlugResult {
  if (!view) return replug(d, childId, target);
  const into = target.parent ? d.nodes[target.parent] : undefined;
  if (spliceable(into) && !target.port) return plugIntoCord(d, view, childId, target.parent!, opts);
  return plugOnPhoto(d, view, childId, target, { ...opts, reachFt: spliceable(into) ? CORD_REACH_FT : undefined });
}

/** "Plugged L05 into C01 tap 3 (a new female there)". */
export function pluggedText(r: ActionResult, childId: string, parent: string, port?: string): string {
  const x = r as PlugResult;
  const where = x.port ?? port;
  return `Plugged ${childId} into ${parent}${where ? ` ${where.replace(/^tap(\d+)$/, 'tap $1')}` : ''}${x.spliced ? ' (a new female there)' : ''}`;
}

/** What to say when plugging in added an extension cord; undefined when it did not. */
export function cordText(res: ActionResult, parent: string | null | undefined): string | undefined {
  const r = res as PlugResult;
  if (!r.cordId) return undefined;
  return `Added ${r.cordId}, ${r.cordFt ? `a ${r.cordFt} ft` : 'an'} extension cord, to reach ${parent}${r.cordFt ? '' : ' (measure the photo to size it)'}`;
}

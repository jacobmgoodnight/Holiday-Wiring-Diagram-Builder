/**
 * Autosave for the open display (no React; the caller passes the store and the draft in, so tests
 * can watch it).
 *
 * Every edit writes a crash draft at once and saves the display shortly after edits stop. A save
 * clears the draft only when nothing newer is waiting, so a page closed mid-edit still recovers
 * the latest text on the next open (`docWithDraft` in `store/doc.ts`).
 */
import type { Doc } from '../store/doc';
import type { Draft } from './drafts';

export type SaveState = 'saved' | 'saving' | 'unavailable' | 'failed';

export interface AutosaveDeps {
  /** False when the browser cannot store anything: nothing is saved or drafted. */
  enabled: () => boolean;
  save: (d: Doc) => Promise<void>;
  readDraft: () => Draft | null;
  writeDraft: (d: Draft | null) => void;
  onState: (s: SaveState) => void;
  /** After a save went through (refresh the plan list, sync soon). */
  afterSave: () => void;
  now?: () => number;
  /** Quiet time after the last edit before saving. */
  delayMs?: number;
}

export interface Autosaver {
  /** An edit was made: draft it now, save it once edits stop. False when storage is off. */
  schedule: (d: Doc) => boolean;
  /** Save what is waiting now (page hidden, another display opening, before a sync). */
  flush: () => Promise<void>;
  /** Save this display now, waiting or not (keeping an edit made during a sync). */
  saveNow: (d: Doc) => Promise<void>;
  /** Drop what is waiting (the display is being deleted). */
  cancel: () => void;
}

export const AUTOSAVE_DELAY_MS = 400;

export function autosaver(deps: AutosaveDeps): Autosaver {
  const now = deps.now ?? Date.now;
  const delay = deps.delayMs ?? AUTOSAVE_DELAY_MS;
  let pending: Doc | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    pending = null;
  };

  const flush = async () => {
    clearTimeout(timer);
    timer = undefined;
    const d = pending;
    pending = null;
    if (!d || !deps.enabled()) return;
    try {
      await deps.save(d);
      // An edit made while this save ran is still waiting: keep its draft and its "saving".
      if (!pending) {
        deps.onState('saved');
        const draft = deps.readDraft();
        if (draft && draft.id === d.id && draft.text === d.text) deps.writeDraft(null);
      }
      deps.afterSave();
    } catch {
      deps.onState('failed');
    }
  };

  const schedule = (d: Doc) => {
    if (!deps.enabled()) return false;
    deps.writeDraft({ id: d.id, text: d.text, at: now() });
    pending = d;
    deps.onState('saving');
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
    return true;
  };

  const saveNow = (d: Doc) => {
    pending = d;
    return flush();
  };

  return { schedule, flush, saveNow, cancel };
}

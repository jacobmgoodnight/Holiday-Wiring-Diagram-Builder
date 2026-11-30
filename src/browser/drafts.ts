/**
 * Per-device leftovers of editing, kept in localStorage and namespaced by the backend's `scope`
 * (the CRM's house id), so a Display id shared by two houses never mixes them up:
 *  - the unsaved-edit copy: the newest text, written synchronously on every edit, so an edit made
 *    just before the tab closed is recovered on the next open. Cleared once the store has it.
 *  - which items are folded in the outline.
 */
const DRAFT_KEY = 'wiring-sketchpad.unsaved';
const FOLD_KEY = 'wiring-sketchpad.folded';

export interface Draft {
  id: string;
  text: string;
  at: number;
}

const scoped = (base: string, scope: string) => (scope ? `${base}@${scope}` : base);

export function readDraft(scope: string): Draft | null {
  try {
    const raw = localStorage.getItem(scoped(DRAFT_KEY, scope));
    const d = raw ? (JSON.parse(raw) as Draft) : null;
    return d && typeof d.id === 'string' && typeof d.text === 'string' && typeof d.at === 'number' ? d : null;
  } catch {
    return null;
  }
}

export function writeDraft(scope: string, d: Draft | null): void {
  try {
    if (d) localStorage.setItem(scoped(DRAFT_KEY, scope), JSON.stringify(d));
    else localStorage.removeItem(scoped(DRAFT_KEY, scope));
  } catch {
    /* storage blocked: the store's autosave still runs */
  }
}

/** Forgets the unsaved-edit copy (the host chose the other version of a conflicting edit). */
export const clearUnsavedEdit = (scope: string) => writeDraft(scope, null);

export function readFolded(scope: string, id: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(`${scoped(FOLD_KEY, scope)}.${id}`) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeFolded(scope: string, id: string, folded: Set<string>): void {
  try {
    localStorage.setItem(`${scoped(FOLD_KEY, scope)}.${id}`, JSON.stringify([...folded]));
  } catch {
    /* per-device convenience only */
  }
}

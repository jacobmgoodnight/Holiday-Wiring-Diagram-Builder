/**
 * The open document: a display's outline text and the model built from it (pure).
 *
 * How the editor opens a saved display, starts a new one and makes a restore point, in one place,
 * so a saved project always reopens the same way (`compat/compat.test.ts` checks it against a
 * project saved by an earlier version).
 */
import type { Display } from '../model/types';
import { type BuildResult, buildDisplay } from '../outline';
import type { Snapshot, StoredDisplay } from './types';
import { lineIdsFromStored } from './types';

export interface Doc {
  id: string;
  text: string;
  result: BuildResult;
}

/** A new display or photo id: time-ordered, with a little randomness. */
export const newId = () => `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** A document from outline text alone (a new display, or the example). */
export function docFromText(id: string, text: string): Doc {
  return { id, text, result: buildDisplay(text, { id }) };
}

/**
 * A saved display, reopened: its text built again on top of the saved model, so IDs and every
 * field the outline cannot express (photos, placements, prices…) come back as saved.
 */
export function docFromStored(rec: StoredDisplay): Doc {
  const lineNodeIds = lineIdsFromStored(rec);
  return {
    id: rec.id,
    text: rec.text,
    result: buildDisplay(rec.text, { previous: { display: rec.display, text: rec.text, lineNodeIds } }),
  };
}

/** An edit made just before the page closed (the unsaved-edit copy), on top of the saved document. */
export function docWithDraft(stored: Doc, draftText: string): Doc {
  return {
    id: stored.id,
    text: draftText,
    result: buildDisplay(draftText, {
      previous: { display: stored.result.display, text: stored.text, lineNodeIds: stored.result.lineNodeIds },
    }),
  };
}

/**
 * A saved display as the editor reopens it at start-up: with the crash draft on top when that draft
 * is of this display, newer than its last save and different from it. `recovered` says the
 * draft was used, so the caller saves the result.
 */
export function reopen(rec: StoredDisplay, draft: { id: string; text: string; at: number } | null): { doc: Doc; recovered: boolean } {
  const stored = docFromStored(rec);
  if (draft && draft.id === rec.id && draft.at > rec.updatedAt && draft.text !== rec.text) return { doc: docWithDraft(stored, draft.text), recovered: true };
  return { doc: stored, recovered: false };
}

/** A restore point of a document as it is now. */
export function snapshotOf(d: Doc, reason: Snapshot['reason'], now = Date.now()): Omit<Snapshot, 'id'> {
  return {
    displayId: d.id,
    at: now,
    reason,
    title: d.result.display.title,
    itemCount: Object.keys(d.result.display.nodes).length,
    text: d.text,
    display: d.result.display,
    lineNodeIds: d.result.lineNodeIds.map((x) => x ?? null),
  };
}

/** A restore point's display, reopened in the document it belongs to (its id kept). */
export function docFromSnapshot(docId: string, snap: Pick<Snapshot, 'text' | 'display' | 'lineNodeIds'>): Doc {
  const prevIds = snap.lineNodeIds.map((x) => x ?? undefined);
  const restoredDisplay: Display = { ...snap.display, id: docId };
  return { id: docId, text: snap.text, result: buildDisplay(snap.text, { previous: { display: restoredDisplay, text: snap.text, lineNodeIds: prevIds } }) };
}

/**
 * Storage records (pure: no IndexedDB here).
 *
 * The record shapes come unchanged from the standalone Builder's `store/db.ts` (Dexie), so a
 * Builder JSON backup imports as-is. Where they are kept is the backend's business
 * (store/backend.ts): the CRM's API (D1 revisions, append-only history, photos in R2) or
 * IndexedDB for the standalone app. See PLAN.md, section 6 and D49.
 */
import type { Display } from '../model/types';

export interface StoredDisplay {
  id: string;
  title: string;
  season: Display['season'];
  year?: number;
  /** Outline text as last edited. */
  text: string;
  /** Model as last built (holds fields the outline cannot express). */
  display: Display;
  /** Line → node id map for `text`, so IDs stay stable across reloads. */
  lineNodeIds: (string | null)[];
  updatedAt: number;
  schema: 1;
}

/** A restore point: a complete copy of one display at a moment. */
export interface Snapshot {
  id?: number;
  /** A server-side id (the CRM's history row), when the backend is not IndexedDB. */
  ref?: string;
  /** Listed without its contents; the backend loads it in full on restore. */
  partial?: boolean;
  displayId: string;
  at: number;
  /** 'sync': the other side of an edit made in two places at once (kept, not pruned). */
  reason: 'auto' | 'manual' | 'before-restore' | 'sync';
  title: string;
  itemCount: number;
  text: string;
  display: Display;
  lineNodeIds: (string | null)[];
}

/** A photo for the overlay, already shrunk. Stored once and shared by copies of a display. */
export interface StoredPhoto {
  id: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
}

export function toStored(text: string, display: Display, lineNodeIds: (string | undefined)[], now = Date.now()): StoredDisplay {
  return {
    id: display.id,
    title: display.title,
    season: display.season,
    year: display.year,
    text,
    display,
    lineNodeIds: lineNodeIds.map((x) => x ?? null),
    updatedAt: now,
    schema: 1,
  };
}

export function lineIdsFromStored(rec: StoredDisplay): (string | undefined)[] {
  return rec.lineNodeIds.map((x) => x ?? undefined);
}

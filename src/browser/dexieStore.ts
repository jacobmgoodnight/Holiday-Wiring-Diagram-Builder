/**
 * Local storage (IndexedDB via Dexie). Everything stays in this browser; JSON export is the
 * backup (Phase 5). Writes go through one queue so a slow write can never land after a newer one.
 */
import Dexie, { type Table } from 'dexie';
import { snapshotsToPrune } from '../model/season';
import type { Display } from '../model/types';
import type { Snapshot, StoredDisplay, StoredPhoto } from '../store/types';
import type { DisplayBackend } from '../store/backend';
import { SAMPLE_OUTLINE } from '../sample';
import type { Preset } from '../presets/presets';
import { planPhotoIds } from '../model/photos';

export type { Meta, Snapshot, StoredDisplay, StoredPhoto };

interface Meta {
  key: string;
  value: unknown;
}

class SketchpadDb extends Dexie {
  displays!: Table<StoredDisplay, string>;
  meta!: Table<Meta, string>;
  snapshots!: Table<Snapshot, number>;
  presets!: Table<Preset & { createdAt: number }, string>;
  photos!: Table<StoredPhoto, string>;
  constructor() {
    super('wiring-sketchpad');
    this.version(1).stores({ displays: 'id, updatedAt', meta: 'key' });
    // v2 adds restore points; existing displays are untouched.
    this.version(2).stores({ displays: 'id, updatedAt', meta: 'key', snapshots: '++id, displayId, at' });
    // v3 adds your own presets ("Save as preset").
    this.version(3).stores({ displays: 'id, updatedAt', meta: 'key', snapshots: '++id, displayId, at', presets: 'id, createdAt' });
    // v4 adds photos for the overlay.
    this.version(4).stores({ displays: 'id, updatedAt', meta: 'key', snapshots: '++id, displayId, at', presets: 'id, createdAt', photos: 'id, createdAt' });
  }
}

let db: SketchpadDb | null = null;
function getDb(): SketchpadDb {
  db ??= new SketchpadDb();
  return db;
}

export async function listDisplays(): Promise<Pick<StoredDisplay, 'id' | 'title' | 'season' | 'year' | 'updatedAt'>[]> {
  const all = await getDb().displays.orderBy('updatedAt').reverse().toArray();
  return all.map(({ id, title, season, year, updatedAt }) => ({ id, title, season, year, updatedAt }));
}

export function getDisplay(id: string): Promise<StoredDisplay | undefined> {
  return getDb().displays.get(id);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await getDb().meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await getDb().meta.put({ key, value });
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialized write. Resolves when this write (and all earlier ones) finished. */
export function saveDisplay(rec: StoredDisplay): Promise<void> {
  const run = queue.then(() => getDb().displays.put(rec)).then(() => undefined);
  queue = run.catch(() => undefined);
  return run;
}

export function addSnapshot(snap: Omit<Snapshot, 'id'>): Promise<void> {
  const run = queue.then(async () => {
    const db = getDb();
    await db.snapshots.add(snap as Snapshot);
    const all = await db.snapshots.where('displayId').equals(snap.displayId).toArray();
    const prune = snapshotsToPrune(all.map((s) => ({ id: s.id!, at: s.at, reason: s.reason })));
    if (prune.length) await db.snapshots.bulkDelete(prune);
  });
  queue = run.catch(() => undefined);
  return run;
}

export async function listSnapshots(displayId: string): Promise<Snapshot[]> {
  const all = await getDb().snapshots.where('displayId').equals(displayId).toArray();
  return all.sort((a, b) => b.at - a.at);
}

export async function listCustomPresets(): Promise<Preset[]> {
  const all = await getDb().presets.orderBy('createdAt').toArray();
  return all.map(({ createdAt: _c, ...p }) => ({ ...p, custom: true }));
}

export async function saveCustomPreset(p: Preset): Promise<void> {
  await getDb().presets.put({ ...p, custom: true, createdAt: Date.now() });
}

export async function deleteCustomPreset(id: string): Promise<void> {
  await getDb().presets.delete(id);
}

/** Every saved display, for a full backup. */
export async function allDisplays(): Promise<StoredDisplay[]> {
  return getDb().displays.orderBy('updatedAt').reverse().toArray();
}

export async function savePhoto(p: StoredPhoto): Promise<string> {
  await getDb().photos.put(p);
  return p.id;
}

export function getPhoto(id: string): Promise<StoredPhoto | undefined> {
  return getDb().photos.get(id);
}

export async function allPhotos(): Promise<StoredPhoto[]> {
  return getDb().photos.toArray();
}

/** Delete photos that no display and no restore point refers to any more. */
async function prunePhotos(): Promise<void> {
  const db = getDb();
  const used = new Set<string>();
  const collect = (d?: Display) => planPhotoIds(d).forEach((id) => used.add(id));
  (await db.displays.toArray()).forEach((r) => collect(r.display));
  (await db.snapshots.toArray()).forEach((r) => collect(r.display));
  const unused = (await db.photos.toCollection().primaryKeys()).filter((k) => !used.has(k));
  if (unused.length) await db.photos.bulkDelete(unused);
}

export function deleteDisplay(id: string): Promise<void> {
  const run = queue.then(async () => {
    await getDb().displays.delete(id);
    await getDb().snapshots.where('displayId').equals(id).delete();
    await prunePhotos();
  });
  queue = run.catch(() => undefined);
  return run;
}

/** True when IndexedDB can be opened (false in some private-browsing modes). */
export async function storageAvailable(): Promise<boolean> {
  try {
    await getDb().open();
    return true;
  } catch {
    return false;
  }
}

/** The standalone app's backend: everything in this browser (IndexedDB). */
export function createDexieBackend(): DisplayBackend {
  return {
    words: {
      saved: 'Saved on this device',
      failed: 'Not saved: storage error',
      deleteNote: 'Its restore points are deleted too, and this cannot be undone here. To keep a copy, tap Back up (💾 on a phone) at the top first.',
      where: 'on this device',
      restoreNote:
        'Complete copies of this plan, kept on this device only. Saved automatically every 10 minutes while you edit (the newest 20 are kept) and whenever you ask. Restoring can be undone.',
      photosNote: 'Photos are shrunk and kept on this device only. They are included in JSON backups.',
      presetsNote: 'as a preset on this device.',
    },
    scope: '',
    sampleHouseUrl: './sample-house.svg',
    features: { themes: true, sample: true, sync: true, safety: true, updates: true, brand: true, gear: true, bins: true, loads: false, aerial: true, aerialEsri: true, mapsLengths: true, sheetPhoto: true },
    storageAvailable,
    listDisplays,
    allDisplays,
    getDisplay,
    saveDisplay,
    deleteDisplay,
    addSnapshot,
    listSnapshots,
    getPhoto,
    savePhoto,
    allPhotos,
    listCustomPresets,
    saveCustomPreset,
    deleteCustomPreset,
    getMeta,
    setMeta,
    newDisplayText: (year: number) => `# New plan ${year}\nO01 Outlet\n`,
  };
}

/** The first display a new standalone store starts with. */
export const STANDALONE_FIRST_TEXT = SAMPLE_OUTLINE;

/**
 * Where the editor keeps displays, restore points, photos and your presets. The editor (App.tsx)
 * calls these functions, and they delegate to the backend the host installs with `setBackend()`:
 *  - the standalone app installs `createDexieBackend()` (browser/dexieStore.ts): this browser;
 *  - the Goodnight Glow CRM installs one over its own API, scoped to one house.
 * The editor is shared: the CRM uses this repository's src/ as it is, at a pinned commit.
 */
import type { Preset } from '../presets/presets';
import type { Snapshot, StoredDisplay, StoredPhoto } from './types';

export type DisplaySummary = Pick<StoredDisplay, 'id' | 'title' | 'season' | 'year' | 'updatedAt'>;

/** A length measured somewhere else (the CRM's roof edges measured from above), offered in Measure. */
export interface KnownLength {
  name: string;
  ft: number;
  /** "from above", "sloped, 6/12". */
  note?: string;
  /** Where it was measured, for the measurement's name: "from above" (the default), "Google Maps". */
  via?: string;
}

/**
 * What the host knows about the house, for the install sheet (D94): the CRM's customer and
 * address, its access and power notes, and the newest photo of the finished lights. The plan's
 * own fields come first; these fill in where the plan has none. Kept where the host keeps them.
 */
export interface SheetDefaults {
  /** "Pat Example · 12 Example St, Greenfield": when the plan has no who and where of its own. */
  who?: string;
  /** The house's own notes, shown under the plan's ("Access", "Power"). */
  notes?: { label: string; text: string }[];
  /** A photo of the finished lights: the lit-up picture when the plan has none of its own. */
  photo?: { photoId: string; label: string };
  /** Where they are changed: "on the customer's page". */
  where?: string;
}

export interface DisplayBackend {
  /** Words for messages: where things are kept. */
  words: {
    /** Save status when saved, e.g. "Saved on this device" or "Saved". */
    saved: string;
    /** Save status when a save failed, e.g. "Not saved: storage error". */
    failed: string;
    /** After 'Delete "<title>"?': what deleting does. */
    deleteNote: string;
    /** Where displays, photos and restore points are kept, e.g. "on this device". */
    where: string;
    /** The Restore points dialog's explanation. */
    restoreNote: string;
    /** Under "Add a photo". */
    photosNote: string;
    /** In "Save as preset". */
    presetsNote: string;
  };
  /**
   * Namespace for per-device leftovers (the unsaved-edit copy, folded items): '' for the
   * standalone app, the house id in the CRM, so two houses never share them.
   */
  scope: string;
  /** URL of the sample house picture ("Try it with a sample house"). */
  sampleHouseUrl: string;
  /**
   * What this host offers. The standalone app has everything; a host that keeps plans itself
   * (the CRM: its own storage, totes, stock and branding) turns its own counterparts off.
   */
  features: {
    /** The light/dark theme button (the CRM is light only). */
    themes: boolean;
    /** Seed a brand-new store with the example display. */
    sample: boolean;
    /** Sync between your devices (end-to-end encrypted, the standalone app's server). */
    sync: boolean;
    /** Backup reminders, the iPhone Home Screen tip, and asking the browser to keep the data. */
    safety: boolean;
    /** "A new version is ready" (the standalone app checks its own published build). */
    updates: boolean;
    /** The app's name and logo in the bar and the tab title. */
    brand: boolean;
    /** Your gear across plans (renumber, match). */
    gear: boolean;
    /** Install → Pack: bins, bin labels and packing in the plan (the CRM packs into its own totes). */
    bins: boolean;
    /**
     * Load check: watts and amps per outlet and circuit, ratings, what needs attention. Off in the
     * standalone app (you chose not to show watts or load there, Phase 3); on in the CRM.
     */
    loads: boolean;
    /**
     * Measure from above in the Photo tab: roof edges on public aerial photos, loaded straight from
     * the browser. Optional: off when absent (the CRM has its own, on its server).
     */
    aerial?: boolean;
    /**
     * Esri World Imagery as a choice there (often the newest photo in growing suburbs). Esri
     * allows tracing features from it by hand; for a business, check Esri's terms first. Optional.
     */
    aerialEsri?: boolean;
    /**
     * In Measure: open Google Maps (satellite) at the house, measure an edge with its own Measure
     * distance, and type the length in. Optional.
     */
    mapsLengths?: boolean;
    /**
     * On the install sheet: add your own photo of the display lit up (stored with the plan's
     * photos). Optional: off when absent.
     */
    sheetPhoto?: boolean;
  };
  storageAvailable(): Promise<boolean>;
  listDisplays(): Promise<DisplaySummary[]>;
  allDisplays(): Promise<StoredDisplay[]>;
  getDisplay(id: string): Promise<StoredDisplay | undefined>;
  /** Saves (creates or updates). A backend that detects a conflicting edit keeps both versions. */
  saveDisplay(rec: StoredDisplay): Promise<void>;
  deleteDisplay(id: string): Promise<void>;
  addSnapshot(snap: Omit<Snapshot, 'id'>): Promise<void>;
  listSnapshots(displayId: string): Promise<Snapshot[]>;
  /** Loads a snapshot listed as `partial`. */
  loadSnapshot?(snap: Snapshot): Promise<Snapshot>;
  getPhoto(id: string): Promise<StoredPhoto | undefined>;
  /** Stores a photo and returns its id: the one given, or the backend's own (the CRM's server id). */
  savePhoto(photo: StoredPhoto): Promise<string>;
  allPhotos(): Promise<StoredPhoto[]>;
  listCustomPresets(): Promise<Preset[]>;
  saveCustomPreset(p: Preset): Promise<void>;
  deleteCustomPreset(id: string): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  /** The outline a new display starts with. */
  newDisplayText(year: number): string;
  /** Lengths measured elsewhere for this house, offered as a photo's known length. Optional. */
  knownLengths?(): Promise<KnownLength[]>;
  /** What the host knows about the house for the install sheet (D94). Optional. */
  sheetDefaults?(): Promise<SheetDefaults>;
}

let current: DisplayBackend | null = null;

export function setBackend(backend: DisplayBackend): void {
  current = backend;
}

function backend(): DisplayBackend {
  if (!current) throw new Error('No display backend installed');
  return current;
}

export const words = () => backend().words;
export const features = () => backend().features;
export const scope = () => backend().scope;
export const storageAvailable = () => backend().storageAvailable();
export const listDisplays = () => backend().listDisplays();
export const allDisplays = () => backend().allDisplays();
export const getDisplay = (id: string) => backend().getDisplay(id);
export const saveDisplay = (rec: StoredDisplay) => backend().saveDisplay(rec);
export const deleteDisplay = (id: string) => backend().deleteDisplay(id);
export const addSnapshot = (snap: Omit<Snapshot, 'id'>) => backend().addSnapshot(snap);
export const listSnapshots = (displayId: string) => backend().listSnapshots(displayId);
export const loadSnapshot = async (snap: Snapshot): Promise<Snapshot> => {
  const b = backend();
  return snap.partial && b.loadSnapshot ? b.loadSnapshot(snap) : snap;
};
export const sampleHouseUrl = () => backend().sampleHouseUrl;
export const getPhoto = (id: string) => backend().getPhoto(id);
export const savePhoto = (photo: StoredPhoto) => backend().savePhoto(photo);
export const allPhotos = () => backend().allPhotos();
export const listCustomPresets = () => backend().listCustomPresets();
export const saveCustomPreset = (p: Preset) => backend().saveCustomPreset(p);
export const deleteCustomPreset = (id: string) => backend().deleteCustomPreset(id);
export const getMeta = <T>(key: string) => backend().getMeta<T>(key);
export const setMeta = (key: string, value: unknown) => backend().setMeta(key, value);
export const newDisplayText = (year: number) => backend().newDisplayText(year);
/** None when the host has nothing (the standalone app) or can't fetch them now. */
export async function knownLengths(): Promise<KnownLength[]> {
  try {
    return (await backend().knownLengths?.()) ?? [];
  } catch {
    return [];
  }
}
/** Nothing when the host has nothing (the standalone app) or can't fetch it now. */
export async function sheetDefaults(): Promise<SheetDefaults> {
  try {
    return (await backend().sheetDefaults?.()) ?? {};
  } catch {
    return {};
  }
}
export { lineIdsFromStored, toStored } from './types';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Diagram } from './diagram/Diagram';
import { downloadBlob, downloadPng, downloadSvg, downloadText, fileSlug } from './browser/exportImage';
import { type BackupPhoto, BackupError, looksLikeBackup, makeBackup, parseBackup, photoIdsOf, planCopy, planImport } from './export/backup';
import { copyText, pastedText } from './browser/clipboard';
import { displayToCsv } from './export/csv';
import { type LayoutDirection, clusterList, clusterOf, layoutDisplay } from './diagram/layout';
import { layoutToSvg } from './diagram/svg';
import {
  type ActionResult,
  ActionError,
  type NodePatch,
  type Target,
  addInlineFemale,
  addNode,
  changeKind,
  deleteNode,
  duplicateNode,
  homeLink,
  replug,
  splitterOnEnd,
  subtreeIds,
  unplug,
  updateNode,
} from './model/actions';
import { displayStats, statsText, endInUse, inlineFemales, isRun, spliceable, takesInlineFemales } from './model/graph';
import { type Direction, navigate, parentOf } from './model/navigate';
import { type Change, compareDisplays, copyForNextYear, nextTitle } from './model/season';
import { type History, initHistory, push, redo, undo } from './model/history';
import type { Display, DisplayNode, MeasuredLength, NodeKind, PhotoView, SheetInfo } from './model/types';
import { type BuildResult, buildDisplay } from './outline';
import { isIosBrowserTab, keepStorage, noteBackup, noteEdit, readSafety, shouldNudgeBackup, shouldShowIosTip, snoozeBackup, writeSafety } from './browser/safety';
import { newVersionAvailable } from './browser/update';
import { changedMarks } from './export/ties';
import { reconcileEdits } from './model/recheck';
import { syncFromModel } from './outline/sync';
import { retitle } from './outline/title';
import { bulbTally, photoNote } from './export/takeoff';
import { iconFor, presetFromNode, presetText, suggest } from './presets/custom';
import { PRESETS, type Preset, presetById } from './presets/presets';
import { noteUsed } from './browser/prefs';
import type { Snapshot, StoredDisplay, StoredPhoto } from './store/types';
import { lineIdsFromStored, toStored } from './store/types';
import { SAMPLE_OUTLINE } from './sample';
import {
  features,
  scope,
  newDisplayText,
  knownLengths,
  type KnownLength,
  addSnapshot,
  allDisplays,
  deleteCustomPreset,
  deleteDisplay,
  listCustomPresets,
  saveCustomPreset,
  listSnapshots,
  loadSnapshot,
  allPhotos,
  getDisplay,
  getPhoto,
  savePhoto,
  getMeta,
  listDisplays,
  sampleHouseUrl,
  saveDisplay,
  setMeta,
  storageAvailable,
  words,
} from './store/backend';
import { LoadSheet } from './ui/LoadSheet';
import { loadReport, warningCount } from './loads/loads';
import { readDraft, readFolded, writeDraft, writeFolded } from './browser/drafts';
import { type InstallDirection, InstallTab } from './ui/InstallTab';
import { DiagramPrint } from './ui/PlanDiagrams';
import { BinLabels } from './ui/BinLabels';
import { ChangesDialog, CopyDialog, NameDialog, PasteDialog, RestoreDialog } from './ui/Dialogs';
import { LabelSheet } from './ui/LabelSheet';
import { setMarks } from './export/labels';
import { FindBox } from './ui/FindBox';
import { HelpSheet } from './ui/HelpSheet';
import { NodePanel } from './ui/NodePanel';
import { SelectionBar } from './ui/SelectionBar';
import { ItemMenu, type MenuEntry, type MenuTarget } from './ui/ItemMenu';
import { useMenusClose } from './ui/menus';
import { needsPlace, placeChoices } from './export/placeNames';
import { ShoppingSheet } from './ui/ShoppingSheet';
import { InstallSheet } from './ui/InstallSheet';
import { TextSheet } from './ui/TextSheet';
import { suggestionsFor } from './presets/suggest';
import {
  addMeasure,
  addPlacedNode,
  addView,
  CORD_REACH_FT,
  moveFemale,
  nearbyUnplugged,
  plugIntoCord,
  plugNearbyIntoCord,
  plugOnPhoto,
  removeFemale,
  removeMeasure,
  removeView,
  setPlacement,
  setRunParts,
  spliceFemale,
  swapEnds,
  updateView,
} from './photo/actions';
import {
  type Pt,
  drawnAsLights,
  drawnAsRun,
  drawsAsArea,
  hasScale,
  isPostWrap,
  partBefore,
  partNames,
  partsLengthFt,
  runLengthFt,
  runParts,
  scaleOnFor,
  wiringLines,
} from './photo/geometry';
import { type LightOpts, lightPatch } from './photo/LightOptions';
import { applyLookToAll, rememberLook, sameKind, withLook } from './photo/lightOpts';
import { base64ToBlob, blobToBase64, prepareImage } from './photo/image';
import type { LightNode, PhotoIntent } from './photo/PhotoEditor';
import { PhotoPane } from './photo/PhotoPane';
import { Palette } from './ui/Palette';
import { PresetPicker } from './ui/PresetPicker';
import { Sheet } from './ui/Sheet';
import { ThemeButton } from './ui/ThemeButton';
import { Brand } from './ui/Brand';
import { BRAND } from './brand';
import { SyncSheet, ago } from './ui/SyncSheet';
import { syncServer } from './sync/api';
import { normalizeCode } from './sync/code';
import type { SyncOutcome } from './sync/engine';
import { useSync } from './sync/useSync';
import { type PlanRef, gearElsewhere, gearHighs, gearSummary, nextGearId, renumberNode, withGearHighs } from './model/gear';
import { GearSheet } from './ui/GearSheet';
import { AerialMeasure } from './photo/AerialMeasure';
import { googleMapsUrl, knownFromAbove } from './photo/aerial';
import { isUntouchedExample } from './sync/example';
import { planPhotoIds, renamePhotos } from './model/photos';

const PHASE0_KEY = 'wiring-sketchpad.phase0.outline';
const OVERALL = '__overall__';
/** Photo: add extension cords automatically when a strand does not reach ("1" or "0"). */
const AUTO_CORDS_KEY = 'wiring-sketchpad.autoCords';
/** Automatic restore points: at most one per display per this interval while editing. */
const AUTO_SNAPSHOT_MS = 10 * 60 * 1000;
interface Doc {
  id: string;
  text: string;
  result: BuildResult;
}

type SaveState = 'saved' | 'saving' | 'unavailable' | 'failed';

interface Toast {
  message: string;
  canUndo?: boolean;
  key: number;
  /** Shown before a sheet opened over it: out of sight until the sheet closes (D106). */
  waiting?: boolean;
}

const newId = () => `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function docFromText(id: string, text: string): Doc {
  return { id, text, result: buildDisplay(text, { id }) };
}

function docFromStored(rec: StoredDisplay): Doc {
  const lineNodeIds = lineIdsFromStored(rec);
  return {
    id: rec.id,
    text: rec.text,
    result: buildDisplay(rec.text, { previous: { display: rec.display, text: rec.text, lineNodeIds } }),
  };
}

const isPhone = () => window.matchMedia('(max-width: 720px)').matches;

type Mode = 'photo' | 'plan' | 'install';
const TAB_KEY = 'wiring-sketchpad.tab';
const LAYOUT_KEY = 'wiring-sketchpad.layout';
const PALETTE_KEY = 'wiring-sketchpad.palette';
/** The tab you were on last (Photo the first time). */
function readTab(): Mode {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return t === 'plan' || t === 'install' ? t : 'photo';
  } catch {
    return 'photo';
  }
}
/** Wide (left to right) or tall (indented): your choice, else tall on phones. */
function readLayout(): LayoutDirection {
  try {
    const v = localStorage.getItem(LAYOUT_KEY);
    if (v === 'wide' || v === 'tall') return v;
  } catch {
    // no storage: use the default
  }
  return isPhone() ? 'tall' : 'wide';
}
const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: this visit only
  }
};
const finePointer = () => window.matchMedia('(pointer: fine)').matches;

function readPhase0(): string | null {
  try {
    return localStorage.getItem(PHASE0_KEY);
  } catch {
    return null;
  }
}

/** Phone layout (bottom selection bar, details in a sheet) vs. side inspector. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 720px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

function targetTitle(t: Target): string {
  if (t.parent === null) return 'Add an outlet or item';
  return t.port ? `Plug into ${t.parent} · socket ${t.port}` : `Plug into ${t.parent}`;
}

/** The plan list's "New plan…" choice on a phone (not a plan id: those are never this). */
const NEW_PLAN = '__new-plan__';

export function App() {
  useMenusClose();
  const [hist, setHist] = useState<History<Doc> | null>(null);
  const doc = hist?.present ?? null;
  const [list, setList] = useState<{ id: string; title: string }[]>([]);
  const [save, setSave] = useState<SaveState>('saved');
  const [view, setView] = useState<string>(OVERALL);
  const [selected, setSelected] = useState<string | undefined>();
  /** Bring the selected item into view; `next` also shows the column to its right (after adding). */
  const [centerRequest, setCenterRequest] = useState<{ n: number; next: boolean } | undefined>();
  const requestCenter = (next: boolean) => setCenterRequest((c) => ({ n: (c?.n ?? 0) + 1, next }));
  const [fitNonce, setFitNonce] = useState(0);
  const [picker, setPicker] = useState<Target | null>(null);
  /** The item next to the socket being filled, for "Another …" suggestions. */
  const [pickerLike, setPickerLike] = useState<string | undefined>();
  const [renaming, setRenaming] = useState<string | undefined>();
  /** Item being renamed in a sheet (phones, and the photo and install tabs: D87). */
  const [renameSheet, setRenameSheet] = useState<string | undefined>();
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [findOpen, setFindOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const phone = usePhone();
  const [moving, setMoving] = useState<string | undefined>();
  const [toast, setToast] = useState<Toast | null>(null);
  /** Backup reminder and iPhone tip state (this device). */
  const [safety, setSafety] = useState(readSafety);
  const updateSafety = (fn: (s: ReturnType<typeof readSafety>) => ReturnType<typeof readSafety>) =>
    setSafety((s) => {
      const next = fn(s);
      writeSafety(next);
      return next;
    });
  const askedToKeep = useRef(false);
  const iosTab = useMemo(() => isIosBrowserTab(), []);
  /** A newer version of the app has been published. */
  const [updateReady, setUpdateReady] = useState(false);
  /** In-page confirmation (browser confirm() is unavailable in some viewers and jarring on phones). */
  const [ask, setAsk] = useState<{ title: string; message: string; confirm: string; resolve: (ok: boolean) => void } | null>(null);
  const confirmInApp = (title: string, message: string, confirm: string) =>
    new Promise<boolean>((resolve) => setAsk({ title, message, confirm, resolve }));
  /** True while another display is being opened: edits wait so they cannot land in the wrong one. */
  const [busy, setBusy] = useState(false);
  const [mode, setModeState] = useState<Mode>(readTab);
  const setMode = useCallback((m: Mode | ((prev: Mode) => Mode)) => {
    setModeState((prev) => {
      const next = typeof m === 'function' ? m(prev) : m;
      remember(TAB_KEY, next);
      return next;
    });
  }, []);
  const [direction, setDirectionState] = useState<LayoutDirection>(readLayout);
  // The desktop strip of items to drag onto sockets: folded away until asked for (D104).
  const [paletteOpen, setPaletteOpen] = useState(() => {
    try {
      return localStorage.getItem(PALETTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const togglePalette = (open: boolean) => {
    setPaletteOpen(open);
    remember(PALETTE_KEY, open ? '1' : '0');
  };
  const setDirection = (d: LayoutDirection) => {
    remember(LAYOUT_KEY, d);
    setDirectionState(d);
    setFitNonce((n) => n + 1);
  };
  const [installDir, setInstallDir] = useState<InstallDirection>('up');
  const [installScope, setInstallScope] = useState('');
  const [diagramPrint, setDiagramPrint] = useState(false);
  const [binLabels, setBinLabels] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  /** Measure from above (the aerial photo screen), over the Photo tab. */
  const [aerialOpen, setAerialOpen] = useState(false);
  /** Naming the plan: renaming it, or right after New. */
  const [naming, setNaming] = useState<null | 'rename' | 'new'>(null);
  const [viewId, setViewId] = useState<string | undefined>();
  const [intent, setIntent] = useState<PhotoIntent | undefined>();
  // Lengths measured elsewhere (a host's roof edges from above), fetched when Measure opens.
  const [known, setKnown] = useState<KnownLength[]>([]);
  useEffect(() => {
    if (intent?.type !== 'scale') return;
    let live = true;
    void knownLengths().then((k) => live && setKnown(k));
    return () => {
      live = false;
    };
  }, [intent?.type]);
  const [autoCords, setAutoCords] = useState(() => {
    try {
      return localStorage.getItem(AUTO_CORDS_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [photoPicker, setPhotoPicker] = useState(false);
  /** "+ Add item here" from a spot's menu: where on the photo (D103). */
  const [photoPickAt, setPhotoPickAt] = useState<Pt | undefined>();
  /** The menu for an item, socket or spot (right-click, press and hold, or ⋯: D103). */
  const [itemMenu, setItemMenu] = useState<{ target: MenuTarget; at?: { x: number; y: number } } | null>(null);
  /** Saving an item as a preset: its name is asked in a sheet. */
  const [presetFor, setPresetFor] = useState<string | undefined>();
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const loadingPhotos = useRef(new Set<string>());
  const [tag, setTag] = useState('');
  /** Plan: highlight what is not on a photo yet. */
  const [missingOnly, setMissingOnly] = useState(false);
  const [dialog, setDialog] = useState<null | 'restore' | 'copy' | 'changes' | 'paste'>(null);
  const [changes, setChanges] = useState<{ source: string | null; list: Change[] | null } | null>(null);
  const lastAuto = useRef(new Map<string, number>());
  const [custom, setCustom] = useState<Preset[]>([]);
  /** The label sheet, for everything, one photo ('view:…') or one item ('item:…'). */
  const [labels, setLabels] = useState<{ scope?: string } | null>(null);
  const labelsOpen = !!labels;
  /** The printable install sheet, for the whole plan or one photo. */
  const [installSheet, setInstallSheet] = useState<{ viewId?: string } | null>(null);
  /** The shopping list, for the whole plan or one photo. */
  const [shopping, setShopping] = useState<{ viewId?: string } | null>(null);
  const shoppingOpen = !!shopping;
  /** The load check: watts and amps per outlet and circuit, and what needs attention. */
  const [loadCheck, setLoadCheck] = useState(false);
  /** Sync with other devices (a code from a #sync= link offers to join it). */
  const [syncOpen, setSyncOpen] = useState<{ link?: string } | null>(null);
  // Only where the host offers it (the standalone app); a host that keeps plans itself has none.
  const server = useMemo(() => (features().sync ? syncServer() : undefined), []);
  /** The plans have loaded (sync starts then). */
  const [booted, setBooted] = useState(false);
  /** Goes up with every edit, so a sync can tell the user edited while it ran. */
  const editSeq = useRef(0);
  const syncSoon = useRef<() => void>(() => undefined);
  /** Photos arrived by sync: look for missing ones again. */
  const [photoNonce, setPhotoNonce] = useState(0);
  const importInput = useRef<HTMLInputElement>(null);
  const excelInput = useRef<HTMLInputElement>(null);
  const refreshCustom = useCallback(async () => {
    if (persist.current) setCustom(await listCustomPresets());
  }, []);
  const persist = useRef(true);
  const canDrag = useMemo(finePointer, []);

  /** Every saved plan (for gear numbers shared across plans). */
  const [plans, setPlans] = useState<PlanRef[]>([]);
  const refreshList = useCallback(async () => {
    if (!persist.current) return;
    setList((await listDisplays()).map(({ id, title }) => ({ id, title })));
    // Oldest first: where two plans disagree, the one that had a number longest keeps it.
    setPlans((await allDisplays()).reverse().map((r) => ({ id: r.id, title: r.title, display: r.display })));
  }, []);
  const highs = useMemo(() => gearHighs(plans), [plans]);

  const open = useCallback((next: Doc) => {
    setHist(initHistory(next));
    setSelected(undefined);
    setMoving(undefined);
    setPicker(null);
    setDialog(null);
    setTag('');
    setMissingOnly(false);
    setIntent(undefined);
    setViewId(undefined);
    setRenaming(undefined);
    setFindOpen(false);
    setTextOpen(false);
    setFolded(readFolded(scope(), next.id));
    // Phones start on one outlet (readable); desktops start on the whole display.
    const clusters = clusterList(next.result.display);
    setView(isPhone() && clusters.length ? clusters[0].id : OVERALL);
    setFitNonce((n) => n + 1);
    if (persist.current) void setMeta('currentId', next.id);
  }, []);

  // Load the last display; on first run migrate the Phase 0 text or seed the example.
  useEffect(() => {
    (async () => {
      persist.current = await storageAvailable();
      if (!persist.current) {
        setSave('unavailable');
        open(docFromText(newId(), readPhase0() ?? SAMPLE_OUTLINE));
        return;
      }
      const currentId = await getMeta<string>('currentId');
      let rec = currentId ? await getDisplay(currentId) : undefined;
      if (!rec) {
        const existing = await listDisplays();
        if (existing.length) rec = await getDisplay(existing[0].id);
      }
      if (rec) {
        const stored = docFromStored(rec);
        const draft = readDraft(scope());
        if (draft && draft.id === rec.id && draft.at > rec.updatedAt && draft.text !== rec.text) {
          // Recover an edit made just before the page closed.
          const recovered = {
            id: rec.id,
            text: draft.text,
            result: buildDisplay(draft.text, {
              previous: { display: stored.result.display, text: stored.text, lineNodeIds: stored.result.lineNodeIds },
            }),
          };
          open(recovered);
          await saveDisplay(toStored(recovered.text, recovered.result.display, recovered.result.lineNodeIds));
        } else open(stored);
        writeDraft(scope(), null);
      } else {
        const first = docFromText(newId(), features().sample ? (readPhase0() ?? SAMPLE_OUTLINE) : newDisplayText(new Date().getFullYear()));
        await saveDisplay(toStored(first.text, first.result.display, first.result.lineNodeIds));
        open(first);
      }
      await refreshList();
      await refreshCustom();
      setBooted(true);
    })().catch(() => {
      persist.current = false;
      setSave('unavailable');
      open(docFromText(newId(), SAMPLE_OUTLINE));
    });
  }, [open, refreshList, refreshCustom]);

  // Autosave shortly after edits stop; flush when the page is hidden or another display opens.
  const pending = useRef<Doc | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    const d = pending.current;
    pending.current = null;
    if (!d || !persist.current) return;
    try {
      await saveDisplay(toStored(d.text, d.result.display, d.result.lineNodeIds));
      if (!pending.current) {
        setSave('saved');
        const draft = readDraft(scope());
        if (draft && draft.id === d.id && draft.text === d.text) writeDraft(scope(), null);
      }
      void refreshList();
      syncSoon.current();
    } catch {
      setSave('failed');
    }
  }, [refreshList]);
  useEffect(() => {
    const hide = () => void flush();
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [flush]);
  const scheduleSave = (d: Doc) => {
    if (!persist.current) return;
    editSeq.current++;
    writeDraft(scope(), { id: d.id, text: d.text, at: Date.now() });
    pending.current = d;
    setSave('saving');
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void flush(), 400);
  };

  const snapshotOf = (d: Doc, reason: Snapshot['reason']): Omit<Snapshot, 'id'> => ({
    displayId: d.id,
    at: Date.now(),
    reason,
    title: d.result.display.title,
    itemCount: Object.keys(d.result.display.nodes).length,
    text: d.text,
    display: d.result.display,
    lineNodeIds: d.result.lineNodeIds.map((x) => x ?? null),
  });

  const commit = (next: Doc, coalesceKey?: string) => {
    if (!hist || busy) return;
    if (hist.present.id !== next.id) return;
    const retie = changedMarks(hist.present.result.display, next.result.display);
    if (retie.length && !window.confirm(['This changes the tie guide for stored or reused gear. Check the physical ties before using the new guide.', ...retie.slice(0,6), ...(retie.length > 6 ? ['And ' + (retie.length - 6) + ' more'] : []), 'Change the guide?'].join('\n'))) return false;
    const checked = reconcileEdits(hist.present.result.display, next.result.display);
    if (checked.nodes !== next.result.display.nodes) {
      next = { id: next.id, ...syncFromModel(checked) };
      showToast('Wiring changed. Check the moved items again on Install.', true);
    } else if (checked !== next.result.display) {
      next = { ...next, result: { ...next.result, display: checked } };
    }
    // Automatic restore point of the state *before* this edit: on the first edit after
    // opening, then at most every 10 minutes.
    const now = Date.now();
    if (persist.current && hist.present.id === next.id && now - (lastAuto.current.get(next.id) ?? 0) > AUTO_SNAPSHOT_MS) {
      lastAuto.current.set(next.id, now);
      void addSnapshot(snapshotOf(hist.present, 'auto')).catch(() => undefined);
    }
    // Never apply an edit to a different display than the one it was made in.
    setHist((h) => (h && h.present.id === next.id ? push(h, next, { coalesceKey }) : h));
    scheduleSave(next);
    if (persist.current && features().safety) {
      updateSafety((s) => noteEdit(s, now));
      // Ask the browser to keep this site's data, once a session, right after a real edit.
      if (!askedToKeep.current) {
        askedToKeep.current = true;
        void keepStorage();
      }
    }
  };

  // Notice when a newer version has been published (production builds only).
  useEffect(() => {
    if (!import.meta.env.PROD || !features().updates) return;
    let live = true;
    const check = () => void newVersionAvailable().then((yes) => live && yes && setUpdateReady(true));
    const first = window.setTimeout(check, 3000);
    const every = window.setInterval(check, 30 * 60 * 1000);
    const onShow = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      live = false;
      window.clearTimeout(first);
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, []);

  const editText = (text: string) => {
    if (!doc) return;
    const result = buildDisplay(text, {
      // New gear typed here gets a number no other plan uses.
      previous: { display: withGearHighs(doc.result.display, highs), text: doc.text, lineNodeIds: doc.result.lineNodeIds },
    });
    commit({ id: doc.id, text, result }, 'text');
  };

  const showToast = (message: string, canUndo = false) => setToast({ message, canUndo, key: Date.now() });
  // A message never covers a dialog or sheet the user just opened. Opening one of these sheets
  // ends it; under the rest (text, help, the item menu, details…) it only waits out of sight,
  // so its Undo is still there when the sheet closes (D106). A message from something done in
  // the open sheet (a renumber in Gear, say) shows as usual.
  const sheetOpen = !!(picker || photoPicker || ask || dialog || textOpen || helpOpen || labels || shopping || installSheet || diagramPrint || binLabels || gearOpen || aerialOpen || naming || renameSheet || syncOpen || itemMenu || presetFor || (phone && detailsOpen));
  const sheetReplaces = !!(dialog || picker || shopping || gearOpen || binLabels || installSheet || labels || diagramPrint || aerialOpen || naming || renameSheet);
  useEffect(() => {
    if (sheetReplaces) setToast(null);
    else setToast((t) => (t && !!t.waiting !== sheetOpen ? { ...t, waiting: sheetOpen } : t));
  }, [sheetOpen, sheetReplaces]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  /** Lengths measured elsewhere and typed in (Google Maps, a tape): one list for the photo and Measure from above. */
  const addLength = (l: MeasuredLength) => act((d) => ({ display: { ...d, lengths: [...(d.lengths ?? []), l] } }));
  const removeLength = (i: number) => act((d) => ({ display: { ...d, lengths: (d.lengths ?? []).filter((_, j) => j !== i) } }));

  /** Run a graph action, write the outline from the model, and record one undo step. */
  const act = (fn: (d: Display) => ActionResult, after?: (r: ActionResult, next: Doc) => void): boolean => {
    if (!doc) return false;
    try {
      // New gear (cords, splitters, plugs, timers) gets a number no other plan uses.
      const r = fn(withGearHighs(doc.result.display, highs));
      const synced = syncFromModel(r.display);
      const next = { id: doc.id, text: synced.text, result: synced.result };
      if (commit(next) === false) return false;
      if (r.warning) showToast(r.warning, true);
      after?.(r, next);
      return true;
    } catch (e) {
      if (e instanceof ActionError) {
        showToast(e.message);
        return false;
      }
      throw e;
    }
  };

  const reveal = (nodeId: string | undefined, next: Doc) => {
    setSelected(nodeId);
    if (!nodeId) return;
    const owner = clusterOf(next.result.display, nodeId);
    if (view !== OVERALL && owner && owner !== view) {
      setView(owner);
      setFitNonce((n) => n + 1);
    }
    requestCenter(true);
  };

  const addPreset = (preset: Preset, target: Target) => {
    if (!preset.id.startsWith('like:') && !preset.useId) noteUsed(preset.id);
    act(
      // In a copy of last year's display, anything added is new this year.
      (d) => addNode(d, withLook(d, { ...preset, isNew: d.copiedFrom ? true : undefined }, !!preset.custom), target),
      (r, next) => reveal(r.nodeId, next),
    );
  };

  const doReplug = (nodeId: string, target: Target) => {
    setMoving(undefined);
    act(
      (d) => replug(d, nodeId, target),
      (r, next) => {
        reveal(r.nodeId, next);
        if (!r.warning) showToast(`Moved ${nodeId} into ${target.parent}${target.port ? ` socket ${target.port}` : ''}`, true);
      },
    );
  };

  const doUndo = () => {
    if (!hist?.past.length) return;
    const h = undo(hist);
    setHist(h);
    scheduleSave(h.present);
    setMoving(undefined);
  };
  const doRedo = () => {
    if (!hist?.future.length) return;
    const h = redo(hist);
    setHist(h);
    scheduleSave(h.present);
  };

  // Undo/redo shortcuts work across both editors (the outline's own undo would skip diagram edits).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inOtherField = !!el && /^(INPUT|SELECT)$/.test(el.tagName);
      const inPanelText = el?.tagName === 'TEXTAREA' && el.getAttribute('aria-label') !== 'Outline';
      // (Not while measuring from above: that screen keeps its own runs until it closes.)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !inOtherField && !inPanelText && !aerialOpen) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          doUndo();
        } else if ((k === 'z' && e.shiftKey) || k === 'y') {
          e.preventDefault();
          doRedo();
        }
      }
      const sheetOpen = !!(picker || photoPicker || ask || dialog || textOpen || helpOpen || labelsOpen || shoppingOpen || installSheet || diagramPrint || binLabels || gearOpen || aerialOpen || naming || renameSheet || syncOpen || itemMenu || presetFor || (phone && detailsOpen));
      if (e.key === 'Escape' && !picker && !photoPicker && !sheetOpen) {
        if (findOpen) setFindOpen(false);
        else if (intent) setIntent(undefined);
        else if (moving) setMoving(undefined);
        else if (selected && !inOtherField) setSelected(undefined);
        return;
      }
      // Mind-map keys on the diagram (desktop keyboards).
      const typing = inOtherField || el?.tagName === 'TEXTAREA' || !!el?.isContentEditable;
      if (typing || sheetOpen || findOpen || renaming || mode === 'install' || e.altKey) return;
      if (e.key === '/' && mode === 'plan') {
        e.preventDefault();
        setFindOpen(true);
        return;
      }
      if (!selected || !display?.nodes[selected] || moving || intent) return;
      const onButton = el?.tagName === 'BUTTON' || el?.tagName === 'SUMMARY';
      const mod = e.ctrlKey || e.metaKey;
      const arrows: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
      if (arrows[e.key] && !mod) {
        e.preventDefault();
        const to = navigate(display, selected, arrows[e.key], folded);
        if (to) jumpTo(to);
      } else if (e.key === 'Tab' && !mod && !e.shiftKey) {
        e.preventDefault();
        plugInto(selected);
      } else if (e.key === 'Enter' && !mod && !onButton) {
        e.preventDefault();
        addBeside(selected);
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected(selected);
      } else if (e.key === 'F2' && mode === 'plan') {
        e.preventDefault();
        startRename(selected);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !mod) {
        e.preventDefault();
        deleteSelected(selected);
      } else if (e.key === ' ' && !onButton && mode === 'plan') {
        e.preventDefault();
        if (childrenCount(selected) > 0 || folded.has(selected)) toggleFold(selected);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const display = doc?.result.display;
  /** Gear from your other plans, offered in the pickers with its own number. */
  const gearPresets = useMemo<Preset[]>(
    () =>
      display
        ? gearElsewhere(plans, display).map((g) => {
            const n = g.uses[0].node;
            return {
              id: `gear:${g.id}`,
              name: `${g.id} ${gearSummary(n)}`,
              icon: iconFor(n),
              group: 'power',
              kind: n.kind,
              subtype: n.subtype,
              label: n.label,
              outputs: n.outputs,
              lengthFt: n.lengthFt,
              color: n.color,
              endFemale: n.endFemale,
              useId: g.id,
              hint: `In ${g.uses.map((u) => u.planTitle).join(', ')}`,
              keywords: `${g.id} gear mine`,
            };
          })
        : [],
    [plans, display],
  );
  const lookupPresets = useMemo(() => [...custom, ...gearPresets], [custom, gearPresets]);
  // Object URLs for this display's photos (loaded once, kept for the session).
  useEffect(() => {
    for (const pid of planPhotoIds(display)) {
      if (photoUrls[pid] || loadingPhotos.current.has(pid)) continue;
      loadingPhotos.current.add(pid);
      void getPhoto(pid).then((p) => {
        if (p) setPhotoUrls((m) => ({ ...m, [pid]: URL.createObjectURL(p.blob) }));
        else loadingPhotos.current.delete(pid); // may still arrive by sync
      });
    }
  }, [display?.views, display?.sheet?.photo, photoUrls, photoNonce]);
  const views = display?.views ?? [];
  const photoView = views.find((v) => v.id === viewId) ?? views[0];
  const clusters = useMemo(() => (display ? clusterList(display) : []), [display]);
  const activeView = view !== OVERALL && !clusters.some((c) => c.id === view) ? OVERALL : view;
  const layout = useMemo(
    () =>
      display
        ? layoutDisplay(display, { focus: activeView === OVERALL ? null : activeView, collapsed: folded, direction, watts: features().loads, note: (n) => photoNote(display, n).text })
        : null,
    [display, activeView, folded, direction],
  );
  const subtreeOf = useCallback((id: string) => (display ? subtreeIds(display, id) : new Set<string>()), [display]);
  const openPicker = useCallback((t: Target, like?: string) => {
    setPicker(t);
    setPickerLike(like);
  }, []);

  const updateFolded = (fn: (s: Set<string>) => void) => {
    if (!doc) return;
    setFolded((prev) => {
      const next = new Set(prev);
      fn(next);
      writeFolded(scope(), doc.id, next);
      return next;
    });
  };
  const toggleFold = (id: string) => updateFolded((f) => (f.has(id) ? f.delete(id) : f.add(id)));

  /** Select an item and bring it into view: unfold what hides it, switch outlet if needed. */
  const jumpTo = (id: string) => {
    if (!display?.nodes[id]) return;
    const ancestors: string[] = [];
    const seen = new Set([id]);
    for (let cur = parentOf(display, id); cur && !seen.has(cur); cur = parentOf(display, cur)) {
      seen.add(cur);
      ancestors.push(cur);
    }
    if (ancestors.some((a) => folded.has(a))) updateFolded((f) => ancestors.forEach((a) => f.delete(a)));
    setSelected(id);
    const owner = clusterOf(display, id);
    if (view !== OVERALL && owner && owner !== view) {
      setView(owner);
      setFitNonce((n) => n + 1);
    }
    requestCenter(false);
  };

  /** "+ Into K01": another item into the same parent, next to the selected one. */
  const addBeside = (id: string) => {
    if (!display) return;
    const home = homeLink(display, id);
    openPicker({ parent: home?.kind === 'power' ? home.from : null }, id);
  };

  const duplicateSelected = (id: string) => act((d) => duplicateNode(d, id), (r, next) => reveal(r.nodeId, next));

  const deleteSelected = (id: string) => {
    if (!display) return;
    const up = parentOf(display, id);
    act((d) => deleteNode(d, id, false));
    setSelected(up);
    showToast(`Deleted ${id}${childrenCount(id) ? '; what was plugged into it is now unplugged' : ''}`, true);
  };
  const childrenCount = (id: string) => (display ? subtreeIds(display, id).size - 1 : 0);

  /**
   * "+ Plug in": a new item into it. A mini string (wrap, icicles, net) whose one female, at the
   * end, is in use offers its parent or a splitter instead of a tap it cannot have (D102).
   */
  const plugInto = (id: string, at?: { x: number; y: number }) => {
    if (display && endInUse(display, id)) {
      setItemMenu({ target: { kind: 'full', id }, at });
      return;
    }
    openPicker({ parent: id });
  };
  /** A 3-way splitter on a full string's end, what was there into its socket 1; then plug in. */
  const splitterAtEnd = (id: string) => {
    const p = presetById('split3');
    const feeds = display ? endInUse(display, id)?.feeds : undefined;
    if (!p || !feeds) return;
    act(
      (d) => splitterOnEnd(d, id, withLook(d, { ...p, isNew: d.copiedFrom ? true : undefined }, false)),
      (r, next) => {
        reveal(r.nodeId, next);
        if (r.nodeId) openPicker({ parent: r.nodeId });
      },
    );
  };
  /** "+ Female" (zip cord, C9 rooflines, stake lights): tap where on the photo, or one more on the plan. */
  const addFemale = (id: string) => {
    const n = display?.nodes[id];
    if (!n) return;
    if (mode === 'photo' && photoView && n.placements?.[photoView.id]?.kind === 'path') {
      setIntent({ type: 'splice', nodeId: id });
      return;
    }
    act(
      (d) => addInlineFemale(d, id),
      (_r, next) => {
        const k = inlineFemales(next.result.display.nodes[id]);
        showToast(`${id} has ${k} inline female${k === 1 ? '' : 's'} now`, true);
      },
    );
  };
  const startMove = (id: string) => {
    if (mode === 'photo') {
      setIntent({ type: 'move', nodeId: id });
      return;
    }
    setMoving(id);
    setDetailsOpen(false);
    showToast(`Now tap where ${id} should plug in`);
  };
  const deleteBranch = (id: string) => {
    act((d) => deleteNode(d, id, true));
    setSelected(undefined);
    setDetailsOpen(false);
    showToast(`Deleted ${id} and everything below it`, true);
  };
  const foldAll = () =>
    updateFolded((f) => {
      if (display) for (const n of Object.values(display.nodes)) if (n.kind !== 'outlet' && childrenCount(n.id) > 0) f.add(n.id);
    });
  /** The menu for an item, socket or spot; an item is selected first, as a click would. */
  const openItemMenu = (target: MenuTarget, at?: { x: number; y: number }) => {
    if (target.kind === 'node') setSelected(target.id);
    setItemMenu({ target, at });
  };

  /**
   * Rename an item: on the plan, in place (mind-map style); on a phone, or on the photo or
   * install tab, in a sheet with a full-size field (D87). The sheet opens inside the tap
   * (flushSync), so an iPhone puts its keyboard up at once; a small field in the zoomed plan
   * made Safari zoom the page instead.
   */
  const startRename = (id: string) => {
    if (phone || mode !== 'plan') {
      flushSync(() => setRenameSheet(id));
      return;
    }
    jumpTo(id);
    setRenaming(id);
  };

  const commitRename = (id: string, label: string | null) => {
    setRenaming(undefined);
    if (label === null || !display?.nodes[id]) return;
    const clean = label.replace(/[[\]]/g, '').trim();
    if (clean === display.nodes[id].label) return;
    act((d) => updateNode(d, id, { label: clean }));
  };

  const showView = (id: string) => {
    setView(id);
    setFitNonce((n) => n + 1);
  };

  const selectFromDiagram = (nodeId: string | undefined) => {
    setSelected(nodeId);
    if (!nodeId) setDetailsOpen(false);
    // The selection bar takes room at the bottom on phones: keep the item in view.
    else requestCenter(false);
  };

  const selectFromOutline = (line: number) => {
    if (!doc) return;
    const nodeId = doc.result.lineFocusIds[line];
    if (!nodeId || nodeId === selected) return;
    jumpTo(nodeId);
  };

  const whileBusy = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const newDisplay = () =>
    whileBusy(async () => {
      await flush();
      const d = docFromText(newId(), newDisplayText(new Date().getFullYear()));
      if (persist.current) await saveDisplay(toStored(d.text, d.result.display, d.result.lineNodeIds));
      open(d);
      await refreshList();
      syncSoon.current();
      setNaming('new'); // name it now, so the list isn't all "New plan 2026"
    });

  const switchTo = (id: string) =>
    whileBusy(async () => {
      setToast(null); // its Undo belongs to the plan being left
      await flush();
      const rec = await getDisplay(id);
      if (rec) open(docFromStored(rec));
    });

  const saveRestorePoint = async () => {
    if (!doc) return;
    await addSnapshot(snapshotOf(doc, 'manual'));
    showToast(`Restore point saved ${words().where}`);
  };

  const restore = async (listed: Snapshot) => {
    let snap: Snapshot;
    try {
      snap = await loadSnapshot(listed);
    } catch {
      showToast('Could not load that restore point. Check the connection and try again.');
      return;
    }
    if (!doc) return;
    void addSnapshot(snapshotOf(doc, 'before-restore'));
    const prevIds = snap.lineNodeIds.map((x) => x ?? undefined);
    const restoredDisplay = { ...snap.display, id: doc.id };
    const result = buildDisplay(snap.text, { previous: { display: restoredDisplay, text: snap.text, lineNodeIds: prevIds } });
    commit({ id: doc.id, text: snap.text, result });
    setDialog(null);
    setSelected(undefined);
    setFitNonce((n) => n + 1);
    showToast(`Restored the version from ${new Date(snap.at).toLocaleString()}`, true);
  };

  const copyDisplay = (title: string) =>
    whileBusy(async () => {
      if (!doc) return;
      await flush();
      const copy = copyForNextYear(doc.result.display, newId(), title);
      const synced = syncFromModel(copy);
      const d = { id: copy.id, text: synced.text, result: synced.result };
      if (persist.current) await saveDisplay(toStored(d.text, d.result.display, d.result.lineNodeIds));
      open(d);
      await refreshList();
      syncSoon.current();
      showToast(`Copied. "${title}" starts with everything planned.`);
    });

  const openChanges = async () => {
    if (!doc?.result.display.copiedFrom) return;
    const src = await getDisplay(doc.result.display.copiedFrom);
    setChanges(src ? { source: src.title, list: compareDisplays(src.display, doc.result.display) } : { source: null, list: null });
    setDialog('changes');
  };

  const showOnDiagram = (id: string) => {
    if (!doc) return;
    setMode('plan');
    setDialog(null);
    jumpTo(id);
    setFitNonce((n) => n + 1);
  };

  /**
   * Change one plan's model: the open one as an edit you can undo; another one in storage,
   * after saving a restore point of it.
   */
  const editPlan = async (planId: string, fn: (d: Display) => Display, message: string) => {
    if (doc && planId === doc.id) {
      act((d) => ({ display: fn(d) }), () => showToast(message, true));
    } else {
      await flush();
      const rec = await getDisplay(planId);
      if (!rec) return;
      await addSnapshot({ displayId: rec.id, at: Date.now(), reason: 'auto', title: rec.title, itemCount: Object.keys(rec.display.nodes).length, text: rec.text, display: rec.display, lineNodeIds: rec.lineNodeIds });
      const synced = syncFromModel(fn(rec.display));
      await saveDisplay(toStored(synced.text, synced.result.display, synced.result.lineNodeIds));
      syncSoon.current();
      showToast(`${message} (a restore point of “${rec.title}” was saved first)`);
    }
    await refreshList();
  };
  const renumberGear = (planId: string, id: string) => {
    const plan = plans.find((p) => p.id === planId);
    const node = plan?.display.nodes[id];
    if (!plan || !node) return;
    const next = nextGearId(node.kind, highs, plan.display);
    void editPlan(planId, (d) => renumberNode(withGearHighs(d, highs), id, next).display, `${id} in “${plan.title}” is now ${next}: relabel it`);
  };
  const matchGear = (fromId: string, toId: string, id: string) => {
    const src = plans.find((p) => p.id === fromId)?.display.nodes[id];
    const dst = plans.find((p) => p.id === toId);
    if (!src || !dst?.display.nodes[id]) return;
    const { label, lengthFt, lengthApprox, color, subtype } = src;
    void editPlan(toId, (d) => updateNode(d, id, { label, lengthFt, lengthApprox, color, subtype }).display, `${id} in “${dst.title}” now matches`);
  };

  /** The same change to several items, as one undo step (with a message you can undo from). */
  const patchMany = (ids: string[], patch: NodePatch, message?: string) =>
    act(
      (d) => {
        let out = d;
        for (const id of ids) if (out.nodes[id]) out = updateNode(out, id, patch).display;
        return { display: out };
      },
      () => message && showToast(message, true),
    );

  /** Open a photo with an item selected (a tag for something on another photo, D89). */
  const showOn = (viewId: string, id: string) => {
    setMode('photo');
    setViewId(viewId);
    setIntent(undefined);
    setSelected(id);
    setFitNonce((k) => k + 1);
  };

  /** Show an item from the Install tab: on a photo it is on (the chosen one first), else on the plan. */
  const showFromInstall = (id: string) => {
    const n = doc?.result.display.nodes[id];
    const vs = doc?.result.display.views ?? [];
    const v = vs.find((x) => x.id === installScope && n?.placements?.[x.id]) ?? vs.find((x) => n?.placements?.[x.id]);
    if (!v) return showOnDiagram(id);
    setMode('photo');
    setViewId(v.id);
    setIntent(undefined);
    setSelected(id);
    setFitNonce((k) => k + 1);
  };

  /** Close the menu (and any group open in it). */
  const closeMenu = (e: React.MouseEvent) => {
    for (let det = (e.currentTarget as HTMLElement).closest('details'); det; det = det.parentElement?.closest('details') ?? null) det.open = false;
  };

  const saveAsPreset = async (nodeId: string, name: string, icon: string) => {
    if (!display) return;
    const p = presetFromNode(display.nodes[nodeId], name, icon, `custom-${Date.now().toString(36)}`);
    await saveCustomPreset(p);
    await refreshCustom();
    showToast(`Saved "${p.name}" to My presets`);
  };

  const deletePreset = async (p: Preset) => {
    if (!(await confirmInApp('Remove preset', `Remove "${p.name}" from My presets? Items already in your plans are not changed.`, 'Remove preset'))) return;
    await deleteCustomPreset(p.id);
    await refreshCustom();
  };

  const exportCsv = () => {
    if (!display) return;
    downloadText(displayToCsv(display), `${fileSlug(display.title)}.csv`, 'text/csv');
  };

  const exportBackup = async () => {
    await flush();
    const backup = makeBackup(await allDisplays(), new Date(), await exportBackupPhotos());
    const day = new Date().toISOString().slice(0, 10);
    downloadText(JSON.stringify(backup, null, 1), `wiring-sketchpad-backup-${day}.json`, 'application/json');
    if (features().safety) updateSafety((s) => noteBackup(s, Date.now()));
    showToast(`Backup of ${backup.displays.length} plan${backup.displays.length === 1 ? '' : 's'} downloaded. Keep it somewhere safe.`);
  };

  /** Excel: the current display's items and wiring as an .xlsx workbook. */
  const exportExcel = async () => {
    if (!display) return;
    try {
      const { displayToWorkbook } = await import('./export/workbook');
      const bytes = displayToWorkbook(display);
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileSlug(display.title)}.xlsx`);
    } catch {
      showToast('Could not make the Excel file.');
    }
  };

  /** Excel import always makes a new display; nothing already here is changed. */
  const importExcel = (file: File) =>
    whileBusy(async () => {
      try {
        const { workbookToDisplay } = await import('./export/workbook');
        const name = file.name.replace(/\.xlsx$/i, '').replace(/[-_]+/g, ' ').trim();
        const { display: imported, warnings } = workbookToDisplay(new Uint8Array(await file.arrayBuffer()), newId(), name);
        await flush();
        const existingTitles = new Set((await listDisplays()).map((d) => d.title));
        if (existingTitles.has(imported.title)) {
          imported.title = `${imported.title} (imported)`;
          imported.comments = imported.comments.map((c) => (c.id === 'c-title' ? { ...c, text: `# ${imported.title}` } : c));
        }
        const synced = syncFromModel(imported);
        const d = { id: imported.id, text: synced.text, result: synced.result };
        if (persist.current) await saveDisplay(toStored(d.text, d.result.display, d.result.lineNodeIds));
        open(d);
        await refreshList();
        const n = Object.keys(d.result.display.nodes).length;
        showToast(
          `Imported "${imported.title}" with ${n} item${n === 1 ? '' : 's'} as a new plan.` +
            (warnings.length ? ` ${warnings.length} row${warnings.length === 1 ? '' : 's'} needed a fix: ${warnings.slice(0, 2).join(' ')}${warnings.length > 2 ? ' …' : ''}` : ''),
        );
      } catch (e) {
        showToast(e instanceof Error && e.message ? e.message : 'Could not read that file.');
      }
    });

  /** A plain device list for other tools (the show-control dashboard) to read. */
  const exportDevices = async () => {
    if (!display) return;
    const { devicesFile } = await import('./export/devices');
    downloadText(JSON.stringify(devicesFile(display), null, 2), `${fileSlug(display.title)}-devices.json`, 'application/json');
    showToast('Device list downloaded. A home dashboard or other app can read this file.');
  };

  /**
   * Copy plan to paste elsewhere (D83): this plan and its photos, as text on the clipboard, for
   * *Paste a copied plan* in another copy of the app (another phone, or the CRM). It must start
   * straight from the tap (see browser/clipboard.ts), so the text is still being made when the
   * copy starts. If the browser won't copy, the same thing downloads as a backup file.
   */
  const copyPlan = () => {
    if (!doc) return;
    const { id, text, result } = doc;
    const made = (async () => {
      await flush();
      const rec = (persist.current && (await getDisplay(id))) || toStored(text, result.display, result.lineNodeIds);
      const photos = (await Promise.all(photoIdsOf(rec.display).map((pid) => getPhoto(pid)))).filter((p): p is StoredPhoto => !!p);
      const copy = planCopy(rec, await Promise.all(photos.map(toBackupPhoto)));
      return { copy, json: JSON.stringify(copy) };
    })();
    void (async () => {
      const ok = await copyText(made.then((m) => m.json));
      try {
        const { copy, json } = await made;
        const n = copy.photos?.length ?? 0;
        const what = `"${copy.displays[0].title}"${n ? ` and its photo${n === 1 ? '' : 's'}` : ''}`;
        if (ok) showToast(`Copied ${what}. In the other app: ⋯ → Paste a copied plan.`);
        else {
          downloadText(json, `${fileSlug(copy.displays[0].title)}-plan.json`, 'application/json');
          showToast(`This browser wouldn't copy, so ${what} downloaded as a file instead. In the other app, bring it in with ⋯ → Import a backup.`);
        }
      } catch {
        showToast('Could not copy this plan.');
      }
    })();
  };

  /** Paste a copied plan (D83): the clipboard's plan comes in as a new display, as a backup file would. */
  const pastePlan = async () => {
    const text = await pastedText();
    // No access to the clipboard (or Safari's Paste button dismissed): a box to paste into.
    if (text === null) return setDialog('paste');
    if (!looksLikeBackup(text)) return showToast('Nothing to paste yet. In the other app, open the plan, then ⋯ → Copy plan to paste elsewhere.');
    await importBackupText(text, true);
  };

  const importBackup = async (file: File) => importBackupText(await file.text(), false);

  const importBackupText = async (json: string, pasted: boolean) => {
    try {
      const backup = parseBackup(json);
      await flush();
      const existing = new Set((await listDisplays()).map((d) => d.id));
      const planned = planImport(existing, backup.displays, newId);
      // A host may store a photo under its own id: point the plans at whatever id it kept.
      const photoIds = new Map<string, string>();
      for (const p of backup.photos ?? []) {
        if (await getPhoto(p.id)) photoIds.set(p.id, p.id);
        else photoIds.set(p.id, await savePhoto({ id: p.id, blob: base64ToBlob(p.base64, p.type), width: p.width, height: p.height, createdAt: Date.now() }));
      }
      for (const rec of planned) await saveDisplay({ ...rec, display: renamePhotos(rec.display, (id) => photoIds.get(id) ?? id) });
      await refreshList();
      syncSoon.current();
      if (planned.length) await switchTo(planned[0].id);
      const copies = planned.filter((r) => r.title.endsWith('(imported)')).length;
      if (pasted && planned.length === 1) showToast(`Pasted "${planned[0].title}"${copies ? ' as a copy (it was already here)' : ''}.`);
      else showToast(`Imported ${planned.length} plan${planned.length === 1 ? '' : 's'}${copies ? `; ${copies} already here came in as copies` : ''}.`);
    } catch (e) {
      showToast(e instanceof BackupError ? e.message : pasted ? 'Could not read the copied plan.' : 'Could not read that file.');
    }
  };

  /** The install sheet's own fields: who and where, notes, the photo of it lit up (D91). */
  const changeSheet = (patch: Partial<SheetInfo>) =>
    act((d) => {
      const sheet: SheetInfo = { ...d.sheet, ...patch };
      for (const k of Object.keys(sheet) as (keyof SheetInfo)[]) if (!sheet[k]) delete sheet[k];
      const { sheet: _old, ...rest } = d;
      return { display: Object.keys(sheet).length ? { ...rest, sheet } : rest };
    });

  /** Your own photo of it lit up, for the sheet: stored with the plan's photos. */
  const addSheetPhoto = async (source: Blob) => {
    try {
      const img = await prepareImage(source);
      let photoId = `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      if (persist.current) photoId = await savePhoto({ id: photoId, blob: img.blob, width: img.width, height: img.height, createdAt: Date.now() });
      setPhotoUrls((m) => ({ ...m, [photoId]: URL.createObjectURL(img.blob) }));
      changeSheet({ photo: { photoId, width: img.width, height: img.height } });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not add that photo.');
    }
  };

  /** Add a photo. `scale`: one already to scale (a view from above, D90): feet per pixel at `width` pixels across. */
  const addPhoto = async (source: Blob, name: string, scale?: { feetPerPx: number; width: number }, demo = false) => {
    if (!display) return false;
    setBusyPhoto(true);
    try {
      const img = await prepareImage(source);
      let photoId = `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      if (persist.current) photoId = await savePhoto({ id: photoId, blob: img.blob, width: img.width, height: img.height, createdAt: Date.now() });
      setPhotoUrls((m) => ({ ...m, [photoId]: URL.createObjectURL(img.blob) }));
      // Unique even when two photos come in the same millisecond.
      const id = `v-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const feetPerPx = scale && (scale.feetPerPx * scale.width) / img.width;
      const view = { id, name, photoId, width: img.width, height: img.height, ...(feetPerPx ? { feetPerPx } : {}) };
      if (!demo && features().sample && doc && isUntouchedExample({ id: doc.id, text: doc.text, display })) {
        // A personal photo gets a separate plan. Leave the example available for practice.
        const blank = docFromText(newId(), newDisplayText(new Date().getFullYear()));
        const next = { id: blank.id, ...syncFromModel(addView(blank.result.display, view).display) };
        if (persist.current) await saveDisplay(toStored(next.text, next.result.display, next.result.lineNodeIds));
        open(next);
        await refreshList();
        syncSoon.current();
        showToast('Started a new plan for your photo. The example is still in your plan list.');
      } else act((d) => addView(d, view));
      setViewId(id);
      setFitNonce((n) => n + 1);
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not add that photo.');
      return false;
    } finally {
      setBusyPhoto(false);
    }
  };

  const addSampleHouse = async () => {
    try {
      const res = await fetch(sampleHouseUrl());
      await addPhoto(await res.blob(), 'Sample house', undefined, true);
    } catch {
      showToast('Could not load the sample house.');
    }
  };

  const removePhotoView = (v: { id: string; name: string }) => {
    // No confirmation: it can be undone from the message that follows.
    act((d) => removeView(d, v.id));
    setViewId(undefined);
    setIntent(undefined);
    showToast(`Removed "${v.name}"`, true);
  };

  const isNewHere = (d: Display) => (d.copiedFrom ? true : undefined);

  /** What a photo intent puts on the photo: a light item is drawn, anything else placed. */
  const photoIntentFor = (p: Preset, target?: Target): PhotoIntent =>
    drawnAsRun(p)
      ? { type: 'draw', presetId: p.id, name: p.name, target, area: drawnAsLights(p) && drawsAsArea(p), shape: isPostWrap(p) ? 'wrap' : undefined }
      : { type: 'place', presetId: p.id, name: p.name, target };

  /** Remember the look chosen for a kind of light, so the next one matches. */
  const remembered = (r: ActionResult, node: Pick<DisplayNode, 'kind' | 'label' | 'category'>, opts?: LightOpts): ActionResult =>
    opts && drawnAsLights(node) ? { ...r, display: rememberLook(r.display, node, opts) } : r;

  /**
   * Plug in on the photo (adding an extension cord when a strand does not reach). Into a zip
   * cord with no female named, a female goes where the item is nearest.
   */
  const plugHere = (d: Display, childId: string, target: Target) => {
    if (!photoView) return replug(d, childId, target);
    const opts = { autoCord: autoCords, isNew: isNewHere(d) };
    const into = target.parent ? d.nodes[target.parent] : undefined;
    if (spliceable(into) && !target.port) return plugIntoCord(d, photoView, childId, target.parent!, opts);
    return plugOnPhoto(d, photoView, childId, target, { ...opts, reachFt: spliceable(into) ? CORD_REACH_FT : undefined });
  };
  /** "Plugged L05 into C01 tap 3 (a new female)". */
  const pluggedNote = (r: ActionResult, childId: string, parent: string, port?: string) => {
    const x = r as ActionResult & { port?: string; spliced?: boolean };
    const where = x.port ?? port;
    return `Plugged ${childId} into ${parent}${where ? ` ${where.replace(/^tap(\d+)$/, 'tap $1')}` : ''}${x.spliced ? ' (a new female there)' : ''}`;
  };
  /** Says so when plugging in added an extension cord; true if it did. */
  const cordNote = (res: ActionResult, parent: string | null | undefined) => {
    const r = res as ActionResult & { cordId?: string; cordFt?: number };
    if (r.cordId)
      showToast(
        `Added ${r.cordId}, ${r.cordFt ? `a ${r.cordFt} ft` : 'an'} extension cord, to reach ${parent}${r.cordFt ? '' : ' (measure the photo to size it)'}`,
        true,
      );
    return !!r.cordId;
  };

  /**
   * After a new item lands on the photo: select it, and if it is not plugged in yet and there
   * is something placed it could plug into, ask for that right away so its cable shows.
   */
  const afterPlaced = (r: ActionResult, next: Doc) => {
    setSelected(r.nodeId);
    const d = next.result.display;
    const n = r.nodeId ? d.nodes[r.nodeId] : undefined;
    if (!n || !photoView || n.kind === 'outlet' || homeLink(d, n.id)) return;
    const others = Object.values(d.nodes).some((o) => o.id !== n.id && o.placements?.[photoView.id] && (o.kind !== 'load' || isRun(o)));
    if (others) setIntent({ type: 'move', nodeId: n.id, fresh: true });
  };

  const placePoint = (it: PhotoIntent, at: Pt) => {
    if (!photoView || it.type !== 'place') return;
    setIntent(undefined);
    const placement = { kind: 'point' as const, x: at[0], y: at[1] };
    if (it.nodeId) {
      const id = it.nodeId;
      act((d) => setPlacement(d, id, photoView.id, placement), () => setSelected(id));
    } else if (it.presetId) {
      const p = presetById(it.presetId, lookupPresets);
      if (!p) return;
      if (!p.useId) noteUsed(p.id);
      const target = it.target;
      act(
        (d) => {
          const r = addPlacedNode(d, { ...p, isNew: isNewHere(d) }, photoView.id, placement);
          return target?.parent ? plugHere(r.display, r.nodeId!, target) : r;
        },
        (r, next) => {
          afterPlaced(r, next);
          cordNote(r, target?.parent);
        },
      );
    }
  };

  const finishRun = (it: PhotoIntent, points: Pt[], opts?: LightOpts, snap?: Target, wrap?: boolean) => {
    if (!photoView || it.type !== 'draw') return;
    setIntent(undefined);
    const placement = it.area ? { kind: 'area' as const, points } : { kind: 'path' as const, points, ...(wrap ? { wrap: true } : {}) };
    if (it.nodeId) {
      const id = it.nodeId;
      // Redrawn where it already was: no need to ask again whether it carries on from elsewhere.
      const redraw = !!display?.nodes[id]?.placements?.[photoView.id];
      act(
        (d) => {
          const placed = setPlacement(d, id, photoView.id, placement);
          const looked = opts ? remembered(updateNode(placed.display, id, lightPatch(d.nodes[id], opts)), d.nodes[id], opts) : placed;
          return snap ? plugHere(looked.display, id, snap) : looked;
        },
        (r, next) => {
          setSelected(id);
          if (cordNote(r, snap?.parent)) return;
          // Drawn on a second photo: more of the same strand, or the same lights again? (D89)
          const n = next.result.display.nodes[id];
          const other = placement.kind === 'path' && !redraw ? partBefore(next.result.display, n, photoView.id) : undefined;
          if (other) setIntent({ type: 'part', nodeId: id, otherViewId: other.id, otherName: other.name });
        },
      );
    } else if (it.presetId) {
      const p = presetById(it.presetId, lookupPresets);
      if (!p) return;
      if (!p.useId) noteUsed(p.id);
      const look = opts ? lightPatch(p, opts) : {};
      // Zip cord drawn on the photo: just the end female; the others go where things plug in.
      const females = spliceable(p) && p.kind === 'cord' ? { outputs: 1 } : {};
      // Starting on an open female wins over where "+ Plug in" was pressed.
      const target = snap ?? it.target;
      act(
        (d) => {
          const r = remembered(addPlacedNode(d, { ...p, ...look, ...females, isNew: isNewHere(d) }, photoView.id, placement), p, opts);
          return target?.parent ? plugHere(r.display, r.nodeId!, target) : r;
        },
        (r, next) => {
          afterPlaced(r, next);
          if (cordNote(r, target?.parent)) return;
          const near = spliceable(p) && r.nodeId ? nearbyUnplugged(next.result.display, photoView, r.nodeId).length : 0;
          if (near) showToast(`${near} item${near === 1 ? '' : 's'} along ${r.nodeId} can plug into it: tap 🔌 Plug in nearby`);
        },
      );
    }
  };

  /** Inline females on a run: splice one in, slide one along, take an empty one off. */
  const spliceAt = (runId: string, along: number) => {
    if (!photoView) return;
    act(
      (d) => spliceFemale(d, runId, photoView.id, along),
      (r) => {
        setSelected(runId);
        setIntent((it) => (it?.type === 'splice' ? { ...it, added: (it.added ?? 0) + 1 } : it));
        showToast(`Spliced an inline female into ${runId} (${'port' in r ? String(r.port).replace('tap', 'tap ') : ''})`, true);
      },
    );
  };
  const slideFemale = (runId: string, index: number, along: number) => photoView && act((d) => moveFemale(d, runId, photoView.id, index, along));
  const dropFemale = (runId: string, index: number) => {
    if (!photoView) return;
    setIntent(undefined);
    act((d) => removeFemale(d, runId, photoView.id, index), () => showToast(`Removed an inline female from ${runId}`, true));
  };

  /** "Add without placing": the new item goes into the plan only. */
  const skipPlacing = (it: PhotoIntent) => {
    if ((it.type !== 'place' && it.type !== 'draw') || !it.presetId) return;
    const p = presetById(it.presetId, lookupPresets);
    setIntent(undefined);
    if (p) addPreset(p, it.target ?? { parent: null });
  };

  const toBackupPhoto = async (p: StoredPhoto): Promise<BackupPhoto> => ({ id: p.id, type: p.blob.type || 'image/jpeg', width: p.width, height: p.height, base64: await blobToBase64(p.blob) });
  const exportBackupPhotos = async () => Promise.all((await allPhotos()).map(toBackupPhoto));

  const removeCurrent = async () => {
    if (!doc || !persist.current) return;
    if (!(await confirmInApp('Delete plan', `Delete "${doc.result.display.title}"? ${words().deleteNote}`, 'Delete plan'))) return;
    pending.current = null;
    window.clearTimeout(saveTimer.current);
    writeDraft(scope(), null);
    await deleteDisplay(doc.id);
    const rest = await listDisplays();
    if (rest.length) await switchTo(rest[0].id);
    else await newDisplay();
    await refreshList();
    syncSoon.current();
  };

  // Load warnings for the bar badge (unknown watts and the like stay in the Load check sheet).
  const loadWarnings = useMemo(() => (display && features().loads ? warningCount(loadReport(display)) : 0), [display]);

  // ---- Sync with other devices ----
  const docRef = useRef(doc);
  docRef.current = doc;
  /** Show the other device's changes: reload or leave the open display, and say what came. */
  const afterSync = async (o: SyncOutcome, editedDuring: boolean) => {
    if (o.photosDown) setPhotoNonce((n) => n + 1);
    if (!o.saved.length && !o.removed.length && !o.kept) return;
    await refreshList();
    const cur = docRef.current;
    const messages: string[] = [];
    if (cur && o.removed.includes(cur.id)) {
      if (editedDuring) {
        // Edited here meanwhile: keep it (it goes back to the cloud on the next sync).
        pending.current = cur;
        await flush();
      } else {
        const rest = await listDisplays();
        if (rest.length) await switchTo(rest[0].id);
        else await newDisplay();
        messages.push(`"${cur.result.display.title}" was deleted on your other device.`);
      }
    } else if (cur && o.saved.includes(cur.id)) {
      const rec = await getDisplay(cur.id);
      if (editedDuring) {
        // Keep the edit made here; the other device's version becomes a restore point.
        if (rec) await addSnapshot({ ...snapshotOf(docFromStored(rec), 'sync') });
        pending.current = docRef.current ?? cur;
        await flush();
        messages.push('Changes from your other device came in while you were editing: they are in Restore points.');
      } else if (rec) {
        const next = docFromStored(rec);
        setHist(initHistory(next));
        setSelected((s) => (s && next.result.display.nodes[s] ? s : undefined));
        setMoving(undefined);
        messages.push('Updated with changes from your other device.');
      }
    }
    const others = o.saved.filter((id) => id !== cur?.id).length;
    if (others) messages.push(`${others} other plan${others === 1 ? '' : 's'} updated from your other device.`);
    if (o.kept) messages.push('Edited on both devices: the other version is saved in Restore points.');
    if (messages.length) showToast(messages.join(' '));
  };
  const sync = useSync({ ready: booted && persist.current, server, beforeSync: flush, afterSync, editSeq });
  syncSoon.current = sync.syncSoon;
  // A sync link (#sync=CODE) offers to join; the code is taken out of the address at once.
  useEffect(() => {
    const m = /^#sync=(.+)$/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const code = normalizeCode(decodeURIComponent(m[1]));
    if (code && server) setSyncOpen({ link: code });
  }, [server]);
  /** Join with a code; this device's untouched starter example is dropped, not sent. */
  const joinSync = async (code: string) => {
    const dropped: string[] = [];
    await sync.join(code, async (remote) => {
      if (!Object.keys(remote.displays).length) return;
      for (const rec of await allDisplays())
        if (!remote.displays[rec.id] && isUntouchedExample(rec)) {
          await deleteDisplay(rec.id);
          dropped.push(rec.id);
        }
    });
    await refreshList();
    if (docRef.current && dropped.includes(docRef.current.id)) {
      const rest = await listDisplays();
      if (rest.length) await switchTo(rest[0].id);
    }
  };
  const forgetCloud = async () => {
    if (!(await confirmInApp('Delete the cloud copy', 'Delete the synced copy from the server? The plans on each device stay where they are, and sync turns off here.', 'Delete cloud copy'))) return;
    try {
      await sync.forget();
      showToast('Cloud copy deleted. Sync is off on this device.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not delete the cloud copy.');
    }
  };

  if (!doc || !layout || !display || !hist) return <div className="loading">Loading…</div>;
  // The host names its own pages (the CRM keeps its own title).
  if (features().brand) document.title = `${display.title} · ${BRAND.name}`;

  const title = display.title;
  // The item or preset being drawn on the photo, for its live preview and light options.
  const draftBase: LightNode | undefined = (() => {
    if (!intent || intent.type !== 'draw') return undefined;
    if (intent.nodeId) return display.nodes[intent.nodeId];
    const p = intent.presetId ? presetById(intent.presetId, lookupPresets) : undefined;
    return p ? { ...p, id: 'new' } : undefined;
  })();
  // Exports show everything, folded branches included.
  const fullLayout = () => layoutDisplay(display, { focus: activeView === OVERALL ? null : activeView, direction, watts: features().loads });
  const exportSvg = () => downloadSvg(layoutToSvg(fullLayout(), title), title);
  const exportPng = () => downloadPng(layoutToSvg(fullLayout(), title), title).catch((e: Error) => showToast(e.message));
  const stats = displayStats(display);
  // Bulbs on the light strands, counted like the shopping list (from lengths typed or measured).
  const bulbs = bulbTally(display);
  const bulbNote = bulbs.bulbs > 0 ? ` · 💡 ${bulbs.approx ? '~' : ''}${bulbs.bulbs.toLocaleString()} bulbs` : '';
  const highlight = selected ? doc.result.lineNodeIds.indexOf(selected) : -1;
  const options = list.some((d) => d.id === doc.id) ? list : [{ id: doc.id, title }, ...list];
  const selNode = selected ? display.nodes[selected] : undefined;
  const allTags = [...new Set(Object.values(display.nodes).flatMap((n) => n.tags))].sort();
  // Plan: what is not on a photo yet (outlets, lights and props), to highlight.
  const notOnPhoto = Object.values(display.nodes).filter((n) => photoNote(display, n).missing);
  const showMissing = missingOnly && notOnPhoto.length > 0;
  const dimmed = showMissing
    ? new Set(Object.values(display.nodes).filter((n) => !photoNote(display, n).missing).map((n) => n.id))
    : tag
      ? new Set(Object.values(display.nodes).filter((n) => !n.tags.includes(tag)).map((n) => n.id))
      : undefined;
  /** On the photo: draw, place, plug in nearby, swap ends, light a bush, join parts, take off (D103). */
  const photoEntries = (n: DisplayNode, v: PhotoView): MenuEntry[] => {
    const pl = n.placements?.[v.id];
    const out: MenuEntry[] = [];
    const group = 'photo';
    const name = `${n.id} ${n.label}`;
    if (drawnAsRun(n)) {
      const area = pl && pl.kind !== 'point' ? pl.kind === 'area' : drawnAsLights(n) && drawsAsArea(n);
      const draw = (asArea: boolean) => setIntent({ type: 'draw', nodeId: n.id, name, area: asArea, shape: !asArea && isPostWrap(n) ? 'wrap' : undefined });
      out.push({ key: 'draw', group, label: `${area ? '🌳' : '✏️'} ${pl && pl.kind !== 'point' ? 'Redraw on photo' : area ? 'Outline on photo' : 'Draw on photo'}`, run: () => draw(area) });
      const near = nearbyUnplugged(display, v, n.id).length;
      if (near)
        out.push({
          key: 'nearby',
          group,
          label: `🔌 Plug in ${near} nearby`,
          run: () =>
            act(
              (d) => plugNearbyIntoCord(d, v, n.id, { autoCord: autoCords, isNew: isNewHere(d) }),
              (r) => showToast(`Plugged ${(r as ActionResult & { plugged: string[] }).plugged.join(', ')} into ${n.id}, each at its own female`, true),
            ),
        });
      if (pl?.kind === 'path') out.push({ key: 'swap', group, label: '⇄ Swap plug and end', run: () => act((d) => swapEnds(d, n.id, v.id), () => showToast(`Swapped the plug and the end of ${n.id}`, true)) });
      // C9 stringers and pathway lights don't wrap a bush; anything already outlined can go back to a run (D106).
      if (drawnAsLights(n) && (area || (n.category !== 'c9' && n.category !== 'pathway')))
        out.push({ key: 'bush', group, label: area ? '✏️ Draw as a run' : '🌳 Light a bush', run: () => draw(!area) });
    } else out.push({ key: 'place', group, label: `📍 ${pl ? 'Move on photo' : 'Place on photo'}`, run: () => setIntent({ type: 'place', nodeId: n.id, name }) });
    if (runParts(n)?.includes(v.id)) {
      out.push({ key: 'unjoin', group, label: 'Not one strand', run: () => act((d) => setRunParts(d, n.id, null), () => showToast(`Each photo shows ${n.id} on its own again`, true)) });
    } else {
      const before = pl?.kind === 'path' ? partBefore(display, n, v.id) : undefined;
      if (before)
        out.push({
          key: 'join',
          group,
          label: `🔗 Carries on from ${before.name}`,
          run: () =>
            act(
              (d) => setRunParts(d, n.id, [...(runParts(d.nodes[n.id]) ?? [before.id]), v.id]),
              (_r, next) => showToast(`${n.id} is one strand: ${partNames(next.result.display, next.result.display.nodes[n.id])}. Its lengths add up.`, true),
            ),
        });
    }
    if (pl) out.push({ key: 'remove', group, label: 'Remove from photo', run: () => act((d) => setPlacement(d, n.id, v.id, null)) });
    return out;
  };

  /** Everything you can do with an item: the ⋯ menu, a right-click, or press and hold (D103). */
  const nodeEntries = (n: DisplayNode): MenuEntry[] => {
    const up = homeLink(display, n.id);
    const parentId = up?.kind === 'power' ? up.from : undefined;
    const below = childrenCount(n.id);
    const out: MenuEntry[] = [{ key: 'plug', group: 'plug', label: '+ Plug in', hint: 'Tab', run: () => plugInto(n.id) }];
    // "+ Into S01" read as plugging this one in again; it adds another next to it (D106).
    if (parentId) out.push({ key: 'beside', group: 'plug', label: `+ Another into ${parentId}`, hint: 'Enter', run: () => addBeside(n.id) });
    if (takesInlineFemales(n)) out.push({ key: 'female', group: 'plug', label: '+ Female', run: () => addFemale(n.id) });
    if (mode === 'photo' && photoView) out.push(...photoEntries(n, photoView));
    else if (mode === 'plan' && (display.views ?? []).some((v) => n.placements?.[v.id]))
      out.push({ key: 'onphoto', group: 'photo', label: '📷 On photo', run: () => showFromInstall(n.id) });
    out.push(
      { key: 'rename', group: 'edit', label: 'Rename', hint: 'F2', run: () => startRename(n.id) },
      { key: 'duplicate', group: 'edit', label: 'Duplicate', hint: 'Ctrl+D', run: () => duplicateSelected(n.id) },
      { key: 'move', group: 'edit', label: 'Move…', run: () => startMove(n.id) },
    );
    if (below > 0 || folded.has(n.id))
      out.push({ key: 'fold', group: 'edit', label: folded.has(n.id) ? `Unfold (${below})` : 'Fold', hint: 'Space', run: () => toggleFold(n.id) });
    out.push({
      key: 'installed',
      group: 'state',
      label: 'Installed',
      on: n.status !== 'planned',
      run: () => act((d) => updateNode(d, n.id, { status: n.status === 'planned' ? 'installed' : 'planned' })),
    });
    if (n.kind === 'outlet') out.push({ key: 'gfci', group: 'state', label: 'GFCI', on: !!n.gfci, run: () => act((d) => updateNode(d, n.id, { gfci: n.gfci ? undefined : true })) });
    else out.push({ key: 'fix', group: 'state', label: '🔧 Needs fixing', on: !!n.fix, run: () => act((d) => updateNode(d, n.id, { fix: n.fix ? undefined : 'Needs fixing' })) });
    if (phone)
      out.push({
        key: 'details',
        group: 'more',
        label: 'Details…',
        run: () => {
          setSelected(n.id);
          setDetailsOpen(true);
        },
      });
    if (up) out.push({ key: 'unplug', group: 'more', label: 'Unplug', run: () => act((d) => unplug(d, n.id), (r, next) => reveal(r.nodeId, next)) });
    out.push({ key: 'preset', group: 'more', label: 'Save as preset…', run: () => setPresetFor(n.id) });
    if (n.kind !== 'outlet') out.push({ key: 'label', group: 'more', label: '🏷 Print a label', run: () => setLabels({ scope: `item:${n.id}` }) });
    out.push({ key: 'delete', group: 'delete', label: 'Delete', hint: 'Del', danger: true, run: () => deleteSelected(n.id) });
    if (below > 0) out.push({ key: 'delete-all', group: 'delete', label: `Delete with ${below} below`, danger: true, run: () => deleteBranch(n.id) });
    return out;
  };

  /** The menu's title, note and entries for what it was opened on. */
  const menuFor = (t: MenuTarget): { title: string; note?: string; entries: MenuEntry[] } | undefined => {
    if (t.kind === 'node') {
      const n = display.nodes[t.id];
      return n && { title: `${n.id} ${n.label}`.trim(), entries: nodeEntries(n) };
    }
    if (t.kind === 'full') {
      const n = display.nodes[t.id];
      const full = n && endInUse(display, n.id);
      if (!full) return undefined;
      const up = homeLink(display, n.id);
      const parentId = up?.kind === 'power' ? up.from : undefined;
      return {
        title: `Plug into ${n.id}?`,
        note: `${n.id}'s end female is in use (it feeds ${full.feeds}). ${n.label || 'It'} has one female, at the end: no inline females on mini strings, wraps, icicles or nets.`,
        entries: [
          ...(parentId ? [{ key: 'parent', label: `+ Into ${parentId} instead`, run: () => openPicker({ parent: parentId }, n.id) }] : []),
          { key: 'splitter', label: `+ Splitter on ${n.id}'s end`, run: () => splitterAtEnd(n.id) },
        ],
      };
    }
    if (t.kind === 'socket') {
      const where = `${t.parent} ${t.port ? t.port.replace(/^tap(\d+)$/, 'tap $1') : 'socket'}`;
      const out: MenuEntry[] = [{ key: 'add', label: '+ Plug something in here', run: () => openPicker({ parent: t.parent, port: t.port }) }];
      if (mode === 'photo' && t.port) {
        const port = t.port;
        out.push({ key: 'connect', label: 'Plug in something on the photo', run: () => setIntent({ type: 'connect', parentId: t.parent, port }) });
        if (t.index !== undefined) {
          const index = t.index;
          out.push({ key: 'off', label: 'Take this female off', danger: true, group: 'off', run: () => dropFemale(t.parent, index) });
        }
      }
      return { title: t.port ? `Open female ${where}` : `Free socket on ${t.parent}`, entries: out };
    }
    const undoEntry: MenuEntry[] = hist.past.length ? [{ key: 'undo', group: 'undo', label: '↶ Undo', hint: 'Ctrl+Z', run: doUndo }] : [];
    if (t.kind === 'plan')
      return {
        title: 'Plan',
        entries: [
          { key: 'outlet', label: '+ Outlet', run: () => openPicker({ parent: null }) },
          { key: 'find', label: 'Find…', hint: '/', run: () => setFindOpen(true) },
          { key: 'fit', group: 'view', label: 'Fit to screen', run: () => setFitNonce((k) => k + 1) },
          { key: 'fold', group: 'view', label: 'Fold all branches', run: foldAll },
          { key: 'unfold', group: 'view', label: 'Unfold all', run: () => updateFolded((f) => f.clear()) },
          ...undoEntry,
        ],
      };
    return {
      title: 'Here on the photo',
      entries: [
        {
          key: 'add',
          label: '+ Add item or lights here',
          run: () => {
            setPhotoPickAt(t.at);
            setPhotoPicker(true);
          },
        },
        { key: 'measure', label: '📏 Measure the photo', run: () => setIntent({ type: 'scale' }) },
        ...undoEntry,
      ],
    };
  };

  const selBarShown = !!selNode && !moving && !intent && mode !== 'install';
  // The second button: what fits this item here (D103). Everything else is in ⋯.
  const selLead = ((): MenuEntry | undefined => {
    if (!selNode) return undefined;
    const all = nodeEntries(selNode);
    const by = (k: string) => all.find((e) => e.key === k);
    if (mode === 'photo' && photoView) {
      const pl = selNode.placements?.[photoView.id];
      if (!pl) return by('draw') ?? by('place');
      return by('nearby') ?? (pl.kind === 'path' ? by('female') : undefined) ?? by('draw') ?? by('place');
    }
    return by('female') ?? by('beside');
  })();
  const selShort = mode === 'photo' && photoView && selNode?.kind === 'cord' ? wiringLines(display, photoView).find((l) => l.short && l.via.includes(selNode.id))?.short : undefined;
  const selFromPhoto = ((): { ft: number; parts?: boolean } | undefined => {
    if (!selNode || mode !== 'photo' || !photoView) return undefined;
    if (runParts(selNode)?.includes(photoView.id)) {
      const ft = partsLengthFt(display, selNode)?.ft;
      return ft ? { ft, parts: true } : undefined;
    }
    const pl = selNode.placements?.[photoView.id];
    const ft = pl ? runLengthFt(pl, photoView, selNode.smooth, scaleOnFor(photoView, selNode, pl)) : undefined;
    return ft ? { ft } : undefined;
  })();
  const selBar = selNode && selBarShown && (
    <SelectionBar
      node={selNode}
      detailsOpen={detailsOpen}
      onDetails={phone ? () => setDetailsOpen((o) => !o) : undefined}
      onPlugIn={() => plugInto(selNode.id)}
      lead={selLead}
      onMore={(at) => setItemMenu({ target: { kind: 'node', id: selNode.id }, at })}
      onRename={() => startRename(selNode.id)}
      note={mode === 'photo' && photoView && runParts(selNode)?.includes(photoView.id) ? `🔗 ${partNames(display, selNode)}` : undefined}
      alert={
        selShort &&
        (selShort.fix ? (
          <button
            type="button"
            className="danger-solid selbar-alert"
            onClick={() =>
              act(
                (d) => updateNode(d, selNode.id, { lengthFt: selShort.fix!, lengthApprox: undefined }),
                () => showToast(`${selNode.id} is now a ${selShort.fix} ft cord`, true),
              )
            }
          >
            📏 Needs ~{selShort.need} ft: use a {selShort.fix} ft cord
          </button>
        ) : (
          <span className="short-note selbar-alert">
            The cords here add up to {selShort.have} ft; this gap needs about {selShort.need} ft.
          </span>
        ))
      }
      places={needsPlace(display, selNode) ? placeChoices(display, selNode) : undefined}
      onPlace={(name) => {
        commitRename(selNode.id, name);
        showToast(`${selNode.id} is now “${name}”`, true);
      }}
      onClose={() => {
        setSelected(undefined);
        setDetailsOpen(false);
      }}
    />
  );
  const nodePanel = selNode && (
    <NodePanel
      key={selNode.id}
      node={selNode}
      fromPhoto={selFromPhoto}
      onPatch={(patch: NodePatch) => act((d) => updateNode(d, selNode.id, patch))}
      onLabel={() => setLabels({ scope: `item:${selNode.id}` })}
      onKind={(kind: NodeKind) => act((d) => changeKind(d, selNode.id, kind), (r) => setSelected(r.nodeId))}
      onLook={(opts) => act((d) => ({ display: rememberLook(updateNode(d, selNode.id, lightPatch(d.nodes[selNode.id], opts)).display, selNode, opts), nodeId: selNode.id }))}
      sameKindCount={sameKind(display, selNode).length}
      onLookAll={(opts) => {
        const n = sameKind(display, selNode).length;
        act((d) => ({ display: applyLookToAll(d, d.nodes[selNode.id], opts), nodeId: selNode.id }), () => showToast(`${n} lights now look the same`, true));
      }}
    />
  );
  const menuNow = itemMenu ? menuFor(itemMenu.target) : undefined;

  return (
    <div className={`app${phone && mode === 'photo' && intent ? ' photo-focus' : ''}`}>
      <header className="bar">
        <div className="bar-title">
          {features().brand && <Brand />}
          <select
            aria-label="Current plan"
            value={doc.id}
            onChange={(e) => {
              // On a phone, New is the list's last choice, so the plan's name has the room (D97).
              if (e.target.value === NEW_PLAN) {
                e.target.value = doc.id;
                void newDisplay();
              } else void switchTo(e.target.value);
            }}
            disabled={!persist.current}
          >
            {options.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id === doc.id ? title : d.title}
              </option>
            ))}
            {phone && <option value={NEW_PLAN}>＋ New plan…</option>}
          </select>
          <span className="counts">
            {statsText(stats)}
            {bulbNote}
          </span>
        </div>
        <div className="bar-actions">
          <span className={`save save-${save}`} role="status">
            {save === 'saved'
              ? words().saved
              : save === 'saving'
                ? 'Saving…'
                : save === 'failed'
                  ? words().failed
                  : 'Not saving: storage unavailable'}
          </span>
          {loadWarnings > 0 && (
            <button type="button" className="load-badge" onClick={() => setLoadCheck(true)} aria-label={`Load check: ${loadWarnings} ${loadWarnings === 1 ? 'warning' : 'warnings'}`} title="Load check">
              ⚡ {loadWarnings}
            </button>
          )}
          {features().sync && sync.state && (
            <button
              type="button"
              className={`sync-dot${sync.status.busy ? ' busy' : sync.status.error ? ' bad' : ''}`}
              aria-label={sync.status.busy ? 'Syncing' : sync.status.error ? 'Not synced: tap for details' : `Synced${sync.state.lastSyncAt ? ` ${ago(sync.state.lastSyncAt)}` : ''}`}
              title={sync.status.error ? `Not synced: ${sync.status.error}` : 'Sync with your other devices'}
              onClick={() => setSyncOpen({})}
            >
              ⇅
            </button>
          )}
          {!phone && (
            <button type="button" onClick={() => void newDisplay()} disabled={!persist.current}>
              New
            </button>
          )}
          <button type="button" onClick={() => void exportBackup()} disabled={!persist.current} aria-label="Back up" title="Download a backup of every plan (restore it from ⋯ → Backup and files → Import a backup)">
            <span className="wide-only">Back up</span>
            <span className="narrow-only" aria-hidden="true">💾</span>
          </button>
          <details className="menu">
            <summary aria-label="More plan actions">⋯</summary>
            <div className="menu-list" role="menu">
              <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); flushSync(() => setNaming('rename')); }}>
                Rename this plan…
              </button>
              {/* An editing tool, not a file: it sat under Backup and files (D106). */}
              <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); setMode((m) => (m === 'install' ? 'plan' : m)); setTextOpen(true); }}>
                Edit as text…
              </button>
              <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); setDialog('copy'); }}>
                Copy for next year…
              </button>
              <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); setShopping({}); }}>
                Shopping list…
              </button>
              {features().gear && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={!persist.current}
                  onClick={(e) => {
                    closeMenu(e);
                    void flush().then(refreshList).then(() => setGearOpen(true));
                  }}
                >
                  Your gear across plans…
                </button>
              )}
              {features().loads && (
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); setLoadCheck(true); }}>
                  Load check…
                </button>
              )}
              {features().sync && (server || sync.state) && (
                <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); setSyncOpen({}); }}>
                  Sync with other devices…
                </button>
              )}
              {/* The rest, folded into groups (one open at a time): every option is still here. */}
              <details className="menu-group" name="menu-group">
                <summary>🖨 Print and labels</summary>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); setInstallSheet({}); }}>
                  Install sheet (print or PDF)…
                </button>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); setLabels({}); }}>
                  Labels and zip ties…
                </button>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); setDiagramPrint(true); }}>
                  Print the plan diagram…
                </button>
              </details>
              <details className="menu-group" name="menu-group">
                <summary>🕘 History</summary>
                <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); setDialog('restore'); }}>
                  Restore points…
                </button>
                {display.copiedFrom && (
                  <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); void openChanges(); }}>
                    Changes since last year…
                  </button>
                )}
              </details>
              <details className="menu-group" name="menu-group">
                <summary>📁 Backup and files</summary>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); copyPlan(); }}>
                  Copy plan to paste elsewhere
                </button>
                <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); void pastePlan(); }}>
                  Paste a copied plan
                </button>
                <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); void exportBackup(); }}>
                  Back up all plans
                </button>
                <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); importInput.current?.click(); }}>
                  Import a backup…
                </button>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); void exportExcel(); }}>
                  Download as Excel (.xlsx)
                </button>
                <button type="button" role="menuitem" disabled={!persist.current} onClick={(e) => { closeMenu(e); excelInput.current?.click(); }}>
                  Import from Excel…
                </button>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); exportCsv(); }}>
                  Download items as CSV
                </button>
                <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); void exportDevices(); }}>
                  Device list for other apps
                </button>
              </details>
              {/* On a phone the theme lives here, so the plan's name has the header (D106). */}
              {features().themes && phone && <ThemeButton menuItem />}
              <button type="button" role="menuitem" className="danger" disabled={!persist.current} onClick={(e) => { closeMenu(e); void removeCurrent(); }}>
                Delete this plan
              </button>
            </div>
          </details>
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Backup file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importBackup(f);
            }}
          />
          <input
            ref={excelInput}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            aria-label="Excel file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importExcel(f);
            }}
          />
          {features().themes && !phone && <ThemeButton />}
        </div>
      </header>
      {(() => {
        // One notice at a time: an update first, then a backup reminder, then the iPhone tip.
        if (updateReady && features().updates)
          return (
            <div className="notice" role="status">
              <span>A new version of the app is ready.</span>
              <button type="button" className="primary" onClick={() => location.reload()}>
                Reload
              </button>
              <button type="button" onClick={() => setUpdateReady(false)}>
                Later
              </button>
            </div>
          );
        const syncedLately = !!sync.state?.lastSyncAt && Date.now() - sync.state.lastSyncAt < 14 * 24 * 60 * 60 * 1000;
        if (features().safety && persist.current && !syncedLately && shouldNudgeBackup(safety, Date.now()))
          return (
            <div className="notice" role="status">
              <span>Your plans are only on this device. Back up so nothing is lost if the browser clears its data.</span>
              <button type="button" className="primary" onClick={() => void exportBackup()}>
                Back up now
              </button>
              <button type="button" onClick={() => updateSafety((s) => snoozeBackup(s, Date.now()))}>
                Later
              </button>
            </div>
          );
        if (features().safety && persist.current && shouldShowIosTip(safety, iosTab))
          return (
            <div className="notice" role="status">
              <span>
                On iPhone, add this app to your Home Screen so Safari keeps your plans: tap <b>Share</b>, then <b>Add to Home Screen</b>.
              </span>
              <button type="button" onClick={() => updateSafety((s) => ({ ...s, iosTipDone: true }))}>
                Got it
              </button>
            </div>
          );
        return null;
      })()}

      <nav className="views" aria-label="View">
        <div className="seg" role="group" aria-label="Mode">
          <button type="button" className={mode === 'photo' ? 'on' : ''} aria-pressed={mode === 'photo'} onClick={() => { setMode('photo'); setMoving(undefined); setFitNonce((n) => n + 1); }}>
            Photo
          </button>
          <button type="button" className={mode === 'plan' ? 'on' : ''} aria-pressed={mode === 'plan'} onClick={() => { setMode('plan'); setIntent(undefined); setFitNonce((n) => n + 1); }}>
            Plan
          </button>
          <button type="button" className={mode === 'install' ? 'on' : ''} aria-pressed={mode === 'install'} onClick={() => { setMode('install'); setMoving(undefined); setIntent(undefined); }}>
            Install
          </button>
        </div>
        {mode === 'plan' && (
          <>
            <button type="button" className={activeView === OVERALL ? 'chip on' : 'chip'} aria-pressed={activeView === OVERALL} onClick={() => showView(OVERALL)} title="Every outlet and what plugs into it">
              All outlets
            </button>
            {clusters.map((c) => (
              <button key={c.id} type="button" className={activeView === c.id ? 'chip on' : 'chip'} aria-pressed={activeView === c.id} onClick={() => showView(c.id)} title={c.title}>
                {c.title}
              </button>
            ))}
            {notOnPhoto.length > 0 && (
              <button
                type="button"
                className={showMissing ? 'chip on' : 'chip'}
                aria-pressed={showMissing}
                onClick={() => setMissingOnly((v) => !v)}
                title="Outlets, lights and props not drawn or placed on any photo yet: tap to highlight them"
              >
                📷 {notOnPhoto.length} not on a photo
              </button>
            )}
            {allTags.length > 0 && (
              <select className="tag-filter" aria-label="Highlight tag" value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">All tags</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
      </nav>

      {mode === 'install' ? (
        <main className="field-mode">
          <InstallTab
            display={display}
            direction={installDir}
            onDirection={setInstallDir}
            scope={installScope}
            onScope={setInstallScope}
            onToggle={(st) =>
              installDir === 'up'
                ? act((d) => updateNode(d, st.id, { status: st.done ? 'planned' : 'installed' }))
                : act((d) => updateNode(d, st.id, { packed: st.done ? undefined : true }))
            }
            onClearPacked={() =>
              act((d) => {
                let out = d;
                for (const n of Object.values(d.nodes)) if (n.packed) out = updateNode(out, n.id, { packed: undefined }).display;
                return { display: out };
              })
            }
            onShow={showFromInstall}
            onPhotoMode={(vid) => {
              setMode('photo');
              if (vid) setViewId(vid);
              setIntent({ type: 'install' });
              setFitNonce((n) => n + 1);
            }}
            onInstallSheet={(vid) => setInstallSheet({ viewId: vid })}
            onPrintDiagram={() => setDiagramPrint(true)}
            onLabels={(vid) => setLabels({ scope: vid ? `view:${vid}` : '' })}
            onFix={(id, fix) => act((d) => updateNode(d, id, { fix }))}
            onPatch={(id, patch) => act((d) => updateNode(d, id, patch))}
            onPatchMany={(ids, patch) => patchMany(ids, patch, patch.storage ? `Put ${ids.length} item${ids.length === 1 ? '' : 's'} in ${patch.storage}` : undefined)}
            onPrintBins={() => setBinLabels(true)}
            packing={features().bins}
          />
        </main>
      ) : (
      <main className={`split${!phone ? ' with-inspector' : ''}${selBarShown ? ' has-selection' : ''}`}>
        <section className={`pane-diagram${mode === 'photo' ? ' photo-mode' : ''}`} aria-label={mode === 'photo' ? 'Photo' : 'Diagram'}>
          {mode === 'photo' ? (
            <PhotoPane
              display={display}
              views={views}
              view={photoView}
              photoUrl={photoView ? photoUrls[photoView.photoId] : undefined}
              knownLengths={[
                ...known,
                ...knownFromAbove(display.aerial),
                ...(display.lengths ?? []).map((l) => ({ name: l.name, ft: l.ft, via: l.via ?? 'Google Maps' })),
              ]}
              onMeasureFromAbove={features().aerial ? () => setAerialOpen(true) : undefined}
              maps={
                features().mapsLengths
                  ? {
                      lengths: display.lengths ?? [],
                      url: googleMapsUrl(display.aerial?.center),
                      onAdd: addLength,
                      onRemove: removeLength,
                    }
                  : undefined
              }
              onPickView={(id) => {
                setViewId(id);
                setIntent(undefined);
                setFitNonce((n) => n + 1);
              }}
              onAddPhoto={(f, name) => void addPhoto(f, name)}
              onAddSample={() => void addSampleHouse()}
              onRemoveView={removePhotoView}
              busyPhoto={busyPhoto}
              selectedId={selected}
              onSelect={(id) => {
                setSelected(id);
                if (!id) setDetailsOpen(false);
              }}
              onMenu={openItemMenu}
              intent={intent}
              setIntent={setIntent}
              onAddItem={() => setPhotoPicker(true)}
              onPlacePoint={placePoint}
              onFinishRun={finishRun}
              onSkipPlacing={skipPlacing}
              draftBase={draftBase}
              onAddMeasure={(m) => {
                if (!photoView) return;
                setIntent(undefined);
                const count = (photoView.measures?.length ?? 0) + 1;
                act(
                  (d) => addMeasure(d, photoView.id, m),
                  () => showToast(count > 1 ? `Scale from ${count} measurements: tap Scale set to see how well they agree` : 'Scale saved: runs now show their length and bulbs', true),
                );
              }}
              onRemoveMeasure={(i) => photoView && act((d) => removeMeasure(d, photoView.id, i))}
              canUndo={hist.past.length > 0}
              canRedo={hist.future.length > 0}
              onUndo={doUndo}
              onRedo={doRedo}
              onMovePlacement={(id, placement) => photoView && act((d) => setPlacement(d, id, photoView.id, placement))}
              onPlugInto={(id, parent, port) => {
                setIntent(undefined);
                act(
                  (d) => plugHere(d, id, { parent, port }),
                  (r) => {
                    setSelected(r.nodeId);
                    if (cordNote(r, parent)) return;
                    if (!r.warning) showToast(pluggedNote(r, id, parent, port), true);
                  },
                );
              }}
              onConnect={(it, childId) => {
                setIntent(undefined);
                act(
                  (d) => plugHere(d, childId, { parent: it.parentId, port: it.port }),
                  (r) => {
                    setSelected(childId);
                    if (cordNote(r, it.parentId)) return;
                    if (!r.warning) showToast(pluggedNote(r, childId, it.parentId, it.port), true);
                  },
                );
              }}
              onConnectNew={(it) => {
                setIntent(undefined);
                openPicker({ parent: it.parentId, port: it.port });
              }}
              onSocketTap={(runId, port) => setIntent({ type: 'connect', parentId: runId, port })}
              onStartPlug={(id) => {
                setSelected(id);
                setIntent({ type: 'move', nodeId: id });
              }}
              onSplice={spliceAt}
              onMoveTap={slideFemale}
              onRemoveFemale={dropFemale}
              onToggleInstalled={(id) => act((d) => updateNode(d, id, { status: d.nodes[id]?.status === 'planned' ? 'installed' : 'planned' }))}
              onShowOn={showOn}
              onJoinParts={(id, join) => {
                const it = intent;
                setIntent(undefined);
                if (!join || it?.type !== 'part' || !photoView) return;
                act(
                  (d) => setRunParts(d, id, [...(runParts(d.nodes[id]) ?? [it.otherViewId]), photoView.id]),
                  (_r, next) => showToast(`${id} is one strand: ${partNames(next.result.display, next.result.display.nodes[id])}. Its lengths add up.`, true),
                );
              }}
              autoCords={autoCords}
              onShoppingList={(viewId) => setShopping({ viewId })}
              onInstallSheet={(viewId) => setInstallSheet({ viewId })}
              onLabels={(viewId) => setLabels({ scope: `view:${viewId}` })}
              onRenameView={(name) => photoView && act((d) => updateView(d, photoView.id, { name }))}
              onToggleAutoCords={() => {
                const next = !autoCords;
                setAutoCords(next);
                try {
                  localStorage.setItem(AUTO_CORDS_KEY, next ? '1' : '0');
                } catch {
                  // private mode: the choice lasts for this visit only
                }
              }}
              blocked={intent?.type === 'move' ? subtreeOf(intent.nodeId) : undefined}
              fitKey={`${doc.id}:${fitNonce}`}
            />
          ) : (
            <>
              {canDrag && !phone && paletteOpen && <Palette selectedId={selected} custom={custom} onPick={(p) => selected && addPreset(p, { parent: selected })} onClose={() => togglePalette(false)} />}
              <div className="diagram-wrap">
                <Diagram
                  layout={layout}
                  selectedId={selected}
                  onSelect={selectFromDiagram}
                  fitKey={`${doc.id}:${activeView}:${fitNonce}`}
                  centerRequest={centerRequest}
                  onAdd={(t) => (t.parent && t.port === undefined ? plugInto(t.parent) : openPicker(t))}
                  onMenu={openItemMenu}
                  onReplug={doReplug}
                  movingId={moving}
                  onCancelMove={() => setMoving(undefined)}
                  subtreeOf={subtreeOf}
                  onDropPreset={(id, target) => {
                    const p = presetById(id, custom);
                    if (p) addPreset(p, target);
                  }}
                  canDrag={canDrag}
                  dimmed={dimmed}
                  undo={{ can: hist.past.length > 0, run: doUndo }}
                  redo={{ can: hist.future.length > 0, run: doRedo }}
                  onExportSvg={exportSvg}
                  onDirection={setDirection}
                  onPalette={canDrag && !phone ? () => togglePalette(!paletteOpen) : undefined}
                  paletteOpen={paletteOpen}
                  onExportPng={exportPng}
                  renamingId={renaming}
                  onStartRename={(id) => {
                    setSelected(id);
                    if (phone) flushSync(() => setRenameSheet(id));
                    else setRenaming(id);
                  }}
                  onRename={commitRename}
                  onUnfold={(id) => updateFolded((f) => f.delete(id))}
                  onFoldAll={foldAll}
                  onUnfoldAll={() => updateFolded((f) => f.clear())}
                  onFind={() => setFindOpen(true)}
                  onHelp={() => setHelpOpen(true)}
                  showMinimap={canDrag && !phone}
                />
                {findOpen && (
                  <FindBox
                    display={display}
                    whereOf={(id) => {
                      const c = clusterOf(display, id);
                      return c === 'unplugged' ? 'not plugged in yet' : c ? `on ${c}` : '';
                    }}
                    onPick={(id) => {
                      setFindOpen(false);
                      jumpTo(id);
                    }}
                    onClose={() => setFindOpen(false)}
                  />
                )}
              </div>
            </>
          )}
          {phone && selBar}
        </section>
        {!phone && (
          <aside className="inspector" aria-label="Inspector">
            {selBarShown && selNode ? (
              <>
                {selBar}
                {nodePanel}
              </>
            ) : (
              <div className="inspector-empty">
                <h2>{title}</h2>
                <p className="muted small">
                  {statsText(stats)}
                  {bulbNote}
                </p>
                {/* What to do here depends on the tab: the photo has its own ways in (D106). */}
                {mode === 'photo' ? (
                  <ul className="tips">
                    <li>
                      <b>Click an item</b> on the photo to see its details here. <b>Right-click</b> it (or ⋯) for everything else.
                    </li>
                    <li>
                      <b>+ Add item</b> puts an outlet, prop or plug on the photo; <b>Draw lights</b> draws a run along the house or round a bush.
                    </li>
                    <li>Drag a run's plug onto what it plugs into. <b>Wiring</b> shows every cord.</li>
                    <li>
                      <b>📏 Measure</b> one thing you know (a garage door) so lengths, bulbs and cords come out right.
                    </li>
                  </ul>
                ) : (
                <ul className="tips">
                  <li>
                    <b>Click an item</b> to plug something in. <b>Right-click</b> it (or ⋯) for everything else: rename, duplicate, move, delete.
                  </li>
                  <li>
                    <b>Click a dashed “+”</b> (an open female or unused socket) to fill that exact one.
                  </li>
                  <li>
                    <b>Keyboard:</b> <kbd>Tab</kbd> plug in, <kbd>Enter</kbd> add beside, <kbd>F2</kbd> rename, <kbd>/</kbd> find,
                    arrows to move around.
                  </li>
                  <li>Drag an item onto a socket to re-plug it. <b>Drag items</b> (top right) shows more to drag in.</li>
                </ul>
                )}
                <button type="button" onClick={() => setHelpOpen(true)}>
                  Colors and shortcuts
                </button>
              </div>
            )}
          </aside>
        )}
      </main>
      )}
      {phone && detailsOpen && selNode && (
        <Sheet title={`${selNode.id} details`} onClose={() => setDetailsOpen(false)}>
          {nodePanel}
        </Sheet>
      )}
      {itemMenu && menuNow && (
        <ItemMenu title={menuNow.title} note={menuNow.note} entries={menuNow.entries} at={itemMenu.at} sheet={phone} onClose={() => setItemMenu(null)} />
      )}
      {presetFor && display.nodes[presetFor] && (
        <NameDialog
          heading={`Save ${presetFor} as a preset`}
          current={display.nodes[presetFor].label}
          label="Preset name"
          hint={`Saves the kind, name, length, socket count and color for your next ${display.nodes[presetFor].kind === 'load' ? 'lights' : 'gear'}: not its connections or status.`}
          onSave={(name) => {
            const id = presetFor;
            setPresetFor(undefined);
            void saveAsPreset(id, name, iconFor(display.nodes[id]));
          }}
          onClose={() => setPresetFor(undefined)}
        />
      )}
      {textOpen && (
        <TextSheet
          value={doc.text}
          onChange={editText}
          readOnly={busy}
          diagnostics={doc.result.diagnostics}
          highlightLine={highlight >= 0 ? highlight : undefined}
          onCursorLine={selectFromOutline}
          suggestFor={(line) => suggest(line, [...custom, ...PRESETS]).map((p) => ({ id: p.id, icon: p.icon, preset: p, text: presetText(p) }))}
          onClose={() => setTextOpen(false)}
        />
      )}
      {helpOpen && <HelpSheet keyboard={canDrag && !phone} onClose={() => setHelpOpen(false)} />}

      {dialog === 'restore' && doc && (
        <RestoreDialog load={() => listSnapshots(doc.id)} onSaveNow={saveRestorePoint} onRestore={restore} onClose={() => setDialog(null)} />
      )}
      {renameSheet && display.nodes[renameSheet] && (
        <NameDialog
          heading={`Rename ${renameSheet}`}
          current={display.nodes[renameSheet].label}
          label={`Name of ${renameSheet}`}
          hint="What you call it on site: “Porch rail minis”, “Garage C9s”, “Left column”."
          suggestions={placeChoices(display, display.nodes[renameSheet])}
          onSave={(name) => {
            const id = renameSheet;
            setRenameSheet(undefined);
            commitRename(id, name);
          }}
          onClose={() => setRenameSheet(undefined)}
        />
      )}
      {naming && (
        <NameDialog
          heading={naming === 'new' ? 'Name this plan' : 'Rename this plan'}
          current={display.title}
          fresh={naming === 'new'}
          onSave={(title) => {
            setNaming(null);
            if (doc && title !== display.title) editText(retitle(doc.text, title));
          }}
          onClose={() => setNaming(null)}
        />
      )}
      {dialog === 'copy' && (
        <CopyDialog from={title} suggested={nextTitle(title)} onCopy={(t) => void copyDisplay(t)} onClose={() => setDialog(null)} />
      )}
      {dialog === 'paste' && (
        <PasteDialog
          onPaste={(text) => {
            setDialog(null);
            if (looksLikeBackup(text)) void importBackupText(text, true);
            else showToast('That is not a copied plan. In the other app, open the plan, then ⋯ → Copy plan to paste elsewhere.');
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'changes' && changes && (
        <ChangesDialog source={changes.source} changes={changes.list} onShow={showOnDiagram} onClose={() => setDialog(null)} />
      )}
      {shopping && (
        <ShoppingSheet
          display={display}
          initialViewId={shopping.viewId}
          onDownloadCsv={(csv, photo) => downloadText(csv, `${fileSlug(title)}${photo ? `-${fileSlug(photo)}` : ''}-shopping-list.csv`, 'text/csv')}
          onPick={(id) => {
            setShopping(null);
            if (mode === 'plan') jumpTo(id);
            else setSelected(id);
          }}
          onPrice={(key, price) =>
            act((d) => {
              const prices = { ...(d.prices ?? {}) };
              if (price === undefined) delete prices[key];
              else prices[key] = price;
              return { display: { ...d, prices } };
            })
          }
          onBought={(key, yes, quantity) =>
            act((d) => {
              const bought = { ...(d.bought ?? {}) };
              if (yes) bought[key] = true;
              else delete bought[key];
              const purchased = { ...d.purchased };
              if (yes && quantity) purchased[key] = quantity;
              else delete purchased[key];
              return { display: { ...d, bought, purchased } };
            })
          }
          onClose={() => setShopping(null)}
        />
      )}
      {loadCheck && features().loads && (
        <LoadSheet
          display={display}
          onPick={(id) => {
            setLoadCheck(false);
            if (mode === 'plan') jumpTo(id);
            else setSelected(id);
          }}
          onClose={() => setLoadCheck(false)}
        />
      )}
      {syncOpen && (
        <SyncSheet
          state={sync.state}
          status={sync.status}
          linkCode={syncOpen.link}
          onTurnOn={sync.turnOn}
          onJoin={joinSync}
          onSyncNow={() => void sync.syncNow()}
          onTurnOff={() => {
            void sync.turnOff();
            showToast('Sync is off on this device. Your plans stay here.');
          }}
          onForget={() => {
            setSyncOpen(null);
            void forgetCloud();
          }}
          onClose={() => setSyncOpen(null)}
        />
      )}
      {diagramPrint && <DiagramPrint display={display} onClose={() => setDiagramPrint(false)} />}
      {binLabels && <BinLabels display={display} onClose={() => setBinLabels(false)} />}
      {aerialOpen && features().aerial && (
        <AerialMeasure
          aerial={display.aerial}
          esri={!!features().aerialEsri}
          lengths={display.lengths ?? []}
          onAddLength={addLength}
          onRemoveLength={removeLength}
          onSave={(aerial) => act((d) => ({ display: { ...d, aerial } }))}
          onClose={() => setAerialOpen(false)}
          // The view from above as a photo, for the largest properties (D90).
          onUseAsPhoto={async (shot) => {
            if (!(await addPhoto(shot.blob, shot.name, shot))) throw new Error('Could not add the photo.');
            setAerialOpen(false);
            setMode('photo');
            showToast(`Added "${shot.name}": a photo from straight above, to scale. Draw long runs on it; check lengths on site.`, true);
          }}
        />
      )}
      {gearOpen && <GearSheet plans={plans} onRenumber={renumberGear} onMatch={matchGear} onClose={() => setGearOpen(false)} />}
      {installSheet && (
        <InstallSheet
          display={display}
          photoUrls={photoUrls}
          initialViewId={installSheet.viewId}
          onClose={() => setInstallSheet(null)}
          onSheet={changeSheet}
          onSheetPhoto={addSheetPhoto}
          onRename={(id, label) => commitRename(id, label)}
        />
      )}
      {labels && (
        <LabelSheet
          display={display}
          initialScope={labels.scope}
          onPatchMany={(ids, patch) => patchMany(ids, patch, `Marked ${ids.length} label${ids.length === 1 ? '' : 's'} as printed`)}
          onPatch={(id, patch) => act((d) => updateNode(d, id, patch))}
          // Turning colours on hands each outlet without one a colour, and (the first time) brown
          // to ground stakes and green to trees and bushes.
          onMarks={(m) => act((d) => ({ display: setMarks(d, m) }))}
          onDownloadCsv={(csv) => downloadText(csv, `${fileSlug(title)}-labels.csv`, 'text/csv')}
          onClose={() => setLabels(null)}
        />
      )}
      {photoPicker && (
        <PresetPicker
          title="Add to the photo"
          gear={gearPresets}
          custom={custom}
          onDeleteCustom={(p) => void deletePreset(p)}
          lead={photoView && <StartHere display={display} view={photoView} onPlace={(it) => { setPhotoPicker(false); setIntent(it); }} />}
          onClose={() => {
            setPhotoPicker(false);
            setPhotoPickAt(undefined);
          }}
          onPick={(p) => {
            setPhotoPicker(false);
            setPhotoPickAt(undefined);
            // Lights are drawn along the house (or around a bush); everything else is placed with a tap.
            const it = photoIntentFor(p);
            // From a spot's menu (D103): placed right there, or the strand starts there.
            if (photoPickAt && it.type === 'place') placePoint(it, photoPickAt);
            else setIntent(photoPickAt && it.type === 'draw' ? { ...it, start: photoPickAt } : it);
          }}
        />
      )}
      {picker && (
        <PresetPicker
          title={targetTitle(picker)}
          custom={custom}
          onDeleteCustom={(p) => void deletePreset(p)}
          suggested={suggestionsFor(display, picker.parent, pickerLike)}
          gear={gearPresets}
          onClose={() => setPicker(null)}
          onPick={(p) => {
            const t = picker;
            setPicker(null);
            // On the photo, plugging something in puts it on the photo too, cable and all.
            if (mode === 'photo' && photoView) setIntent(photoIntentFor(p, t));
            else addPreset(p, t);
          }}
        />
      )}
      {ask && (
        <Sheet
          title={ask.title}
          onClose={() => {
            ask.resolve(false);
            setAsk(null);
          }}
        >
          <p>{ask.message}</p>
          <div className="row confirm-row">
            <button
              type="button"
              onClick={() => {
                ask.resolve(false);
                setAsk(null);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="danger-solid"
              onClick={() => {
                ask.resolve(true);
                setAsk(null);
              }}
            >
              {ask.confirm}
            </button>
          </div>
        </Sheet>
      )}
      {toast && !toast.waiting && (
        <div className="toast" role="status" key={toast.key}>
          <span>{toast.message}</span>
          {toast.canUndo && (
            <button
              type="button"
              onClick={() => {
                doUndo();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * "Start here" at the top of "+ Add item" on a photo without an outlet or a scale yet:
 * everything plugs into an outlet, and measuring makes lengths and cords come out right.
 */
function StartHere({ display, view, onPlace }: { display: Display; view: Pick<PhotoView, 'id' | 'feetPerPx' | 'yard'>; onPlace: (it: PhotoIntent) => void }) {
  const onPhoto = Object.values(display.nodes).filter((n) => n.placements?.[view.id]);
  const hasOutlet = onPhoto.some((n) => n.kind === 'outlet');
  if (hasOutlet && hasScale(view)) return null;
  const waiting = Object.values(display.nodes).find((n) => n.kind === 'outlet' && !n.placements?.[view.id]);
  return (
    <section className="start-here" aria-label="Start here">
      <h3>Start here</h3>
      <p className="muted small">
        {!hasOutlet ? 'Put an outlet on the photo first: everything plugs into one.' : ''}
        {!hasScale(view) ? ' Measuring the photo makes lengths, bulbs and cords come out right.' : ''}
      </p>
      <div className="start-row">
        {!hasOutlet && (
          <button
            type="button"
            className="primary"
            onClick={() => onPlace(waiting ? { type: 'place', nodeId: waiting.id, name: `${waiting.id} ${waiting.label}` } : { type: 'place', presetId: 'outlet', name: 'Outlet' })}
          >
            🔌 {waiting ? `Place ${waiting.id} ${waiting.label}` : 'Add an outlet'}
          </button>
        )}
        {!hasScale(view) && (
          <button type="button" onClick={() => onPlace({ type: 'scale' })}>
            📏 Measure the photo
          </button>
        )}
      </div>
    </section>
  );
}

import { type PointerEvent as RPointerEvent, forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KnownLength } from '../store/backend';
import { prettyPort, toneOf } from '../diagram/layout';
import { type Target, subtreeIds } from '../model/actions';
import type { Display, DisplayNode, Measure, MeasuredLength, Placement, PhotoView } from '../model/types';
import { GoogleLengths } from './GoogleLengths';
import { measureSpread } from './actions';
import { type MenuTarget, useHold } from '../ui/ItemMenu';
import { powerParent, spliceable, unusedSockets } from '../model/graph';
import { iconFor } from '../presets/custom';
import { TONE_COLORS } from '../diagram/svg';
import {
  scaleOnFor,
  lengthFtAlong,
  wrapLengthFt,
  hasScale,
  gapFt,
  drawnAsLights,
  type PhotoLink,
  type Pt,
  areaBulbs,
  areaSizeFt,
  areaStyle,
  bounds,
  bulbColors,
  bulbCount,
  bulbSpacingPx,
  cablePath,
  pointAlong,
  footPx,
  nearestOnPolyline,
  nearestOpenSocket,
  runSocketSpots,
  pointsAlong,
  crossPhotoLinks,
  partsLengthFt,
  runParts,
  runStyle,
  shapePx,
  spacingInOf,
  toFrac,
  toPx,
  wireColorOf,
  wiringLines,
} from './geometry';
import { type LightOpts, LightOptions, lightOptsOf } from './LightOptions';
import { lookFor } from './lightOpts';
import { type EdgeMap, followEdge, snapPoint } from './edges';
import { loadEdgeMap } from '../browser/edgesLoader';
import { type RoofSegment, roofSegments, segmentToAdd } from './roofline';
import { type DrawShape, MEGA_TREE_STRANDS, SHAPE_HINT, SHAPE_TAPS, megaTreeStrands, shapePoints, wrapAxis, wrapPoints } from './shapes';
import { installSteps } from '../export/installSteps';
import { bulbTally } from '../export/takeoff';
import { paintNightSky } from '../browser/night';
import { DEFAULT_NIGHT_LEVEL, nightVars } from './night';
import { TieMark } from './TieMark';
import { type Ties, tieHex, tiesFor, tiesText } from '../export/ties';
import { tieMarks } from './tieMarks';
import { noAutoscroll, otherButton, released } from './pointer';

const FOLLOW_KEY = 'wiring-sketchpad.followEdges';
const readFollow = () => {
  try {
    return localStorage.getItem(FOLLOW_KEY) === '1';
  } catch {
    return false;
  }
};
const SUGGEST_KEY = 'wiring-sketchpad.suggestEdges';
/** One tap, one point. */
const ONE = { n: 1, c: 1 };
const readSuggest = () => {
  try {
    return localStorage.getItem(SUGGEST_KEY) === '1';
  } catch {
    return false;
  }
};
const remember = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    // private mode: this visit only
  }
};

/** The night look at a level, as CSS variables on the photo (the sky, the colour, the glow). */
function nightStyle(level: number): React.CSSProperties {
  return nightVars(level) as React.CSSProperties;
}

/** What a dragged plug would plug into: an outlet or splitter, or a female on a run. `full`: a splitter with no free outlet. */
type PlugTarget = { id: string; port?: string; at: Pt; name: string; full?: boolean };

/** Items with a plug of their own on the photo (an outlet is the wall; a tote holds things). */
const hasPlug = (n: DisplayNode) => n.kind !== 'outlet' && n.kind !== 'enclosure';

/** Free outlets on a splitter, smart plug or cord, when it says how many it has. */
const freeOutlets = (d: Display, n: DisplayNode) => (n.outputs !== undefined && n.kind !== 'load' ? unusedSockets(d, n.id) : undefined);
const LEGEND_KEY = 'wiring-sketchpad.plugLegend';
const readLegend = () => {
  try {
    return localStorage.getItem(LEGEND_KEY) !== '0';
  } catch {
    return true;
  }
};

/** What the next tap on the photo does. */
export type PhotoIntent =
  /** Tap once to put an item (or a new one from a preset) on the photo. */
  | { type: 'place'; nodeId?: string; presetId?: string; name: string; target?: Target }
  /** Tap along the house to draw lights; `area` outlines a bush instead. */
  | { type: 'draw'; nodeId?: string; presetId?: string; name: string; target?: Target; area?: boolean; shape?: DrawShape; start?: Pt }
  | { type: 'scale' }
  /** Tap what this item plugs into; `fresh` right after adding it ("Later" instead of Cancel). */
  | { type: 'move'; nodeId: string; fresh?: boolean }
  /** An open female was tapped: tap the strand or item that plugs into it. */
  | { type: 'connect'; parentId: string; port: string }
  /** Tap along a run to splice inline females into it. */
  | { type: 'splice'; nodeId: string; added?: number }
  /** Install day: tap each item as you put it up (marks it installed, or back to planned). */
  | { type: 'install' }
  /**
   * A run was just drawn here and is on another photo too: is it more of the same strand
   * (its parts add up) or the same lights again from another angle? (D89)
   */
  | { type: 'part'; nodeId: string; otherViewId: string; otherName: string };

/** Things of known size, for measuring the photo. */
export const MEASURE_REFS: { name: string; ft: number; size: string }[] = [
  { name: 'Double garage door', ft: 16, size: '16 ft' },
  { name: 'Single garage door', ft: 9, size: '8–9 ft' },
  { name: 'Front door, wide', ft: 3, size: '3 ft' },
  { name: 'Front door, tall', ft: 6.67, size: '6 ft 8 in' },
  { name: 'Window (often)', ft: 3, size: '3 ft' },
];

/**
 * Things lying in the yard, for the yard's scale (rough sizes: a tape measure is better).
 * Two at different distances let the scale follow the depth.
 */
export const YARD_REFS: { name: string; ft: number; size: string }[] = [
  { name: 'Sidewalk square (often)', ft: 5, size: '5 ft' },
  { name: 'Front walk (often)', ft: 4, size: '4 ft wide' },
  { name: 'One-car driveway', ft: 10, size: '~10 ft wide' },
  { name: 'Two-car driveway', ft: 18, size: '~18 ft wide' },
  { name: 'A car, long side', ft: 15, size: '~15 ft' },
];

/** What a light item looks like: a plan item, or a preset about to become one. */
export type LightNode = Pick<DisplayNode, 'id' | 'kind' | 'label' | 'category' | 'color' | 'bulbColors' | 'spacingIn' | 'smooth' | 'wireColor'>;

export interface PhotoEditorProps {
  /** Right-click, or press and hold on a phone: the menu for what is there (D103). */
  onMenu?: (target: MenuTarget, at: { x: number; y: number }) => void;
  display: Display;
  view: PhotoView;
  photoUrl?: string;
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
  intent?: PhotoIntent;
  /** The item (or preset) being drawn or placed, for the live preview and its options. */
  draftBase?: LightNode;
  onCancelIntent: () => void;
  onPlacePoint: (intent: PhotoIntent, at: Pt) => void;
  /** `snap`: the drawing started on an open female, so the new run plugs in there. */
  onFinishRun: (intent: PhotoIntent, points: Pt[], opts?: LightOpts, snap?: Target, wrap?: boolean) => void;
  /** Add the new item to the plan without putting it on the photo. */
  onSkipPlacing?: (intent: PhotoIntent) => void;
  /** Measure: a line over something of known length (several are combined). */
  onAddMeasure: (m: Measure) => void;
  onRemoveMeasure: (index: number) => void;
  /** Lengths measured elsewhere (roof edges from above), offered as known lengths. */
  knownLengths?: KnownLength[];
  /** Open Measure from above (when the host offers it). */
  onMeasureFromAbove?: () => void;
  /** Lengths measured in Google Maps (when the host offers it): the list, its link, add and remove. */
  maps?: { lengths: MeasuredLength[]; url: string; onAdd: (l: MeasuredLength) => void; onRemove: (index: number) => void };
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onMovePlacement: (nodeId: string, placement: Placement) => void;
  /** Move intent: plug the moving item into the tapped one (into the nearest open female on a run). */
  onPlugInto: (nodeId: string, parentId: string, port?: string) => void;
  /** Connect intent: plug the tapped item into the chosen female. */
  onConnect: (intent: Extract<PhotoIntent, { type: 'connect' }>, childId: string) => void;
  /** Connect intent: plug a new item from the picker into the chosen female. */
  onConnectNew: (intent: Extract<PhotoIntent, { type: 'connect' }>) => void;
  /** A female on a run was tapped (nothing else going on). */
  onSocketTap: (runId: string, port: string) => void;
  /** A run's plug tapped: choose what it plugs into (as Move…). */
  onStartPlug?: (runId: string) => void;
  onSplice: (runId: string, along: number) => void;
  onMoveTap: (runId: string, index: number, along: number) => void;
  onRemoveFemale: (runId: string, index: number) => void;
  /** Install mode: an item was tapped (installed ⇄ planned). */
  onToggleInstalled: (id: string) => void;
  /** A tag for something on another photo was tapped: open that photo with it selected (D89). */
  onShowOn?: (viewId: string, nodeId: string) => void;
  /** Part intent: this run goes on from its other photo (true) or shows the same lights again. */
  onJoinParts?: (nodeId: string, join: boolean) => void;
  /** Items that cannot be plug targets for the moving item. */
  blocked?: Set<string>;
  night: boolean;
  /** How dark the night preview is: 0 dusk to 1 night. */
  nightLevel?: number;
  onNightLevel?: (level: number) => void;
  wiring: boolean;
  tieGuide?: boolean;
  tieFilter?: string;
  fitKey: string;
}

interface Xf {
  x: number;
  y: number;
  k: number;
}

const TAP_SLOP = 6;
/** Shape choices while drawing a run. */
const SHAPES: [DrawShape, string][] = [
  ['free', 'Free'],
  ['outline', '▭ Outline'],
  ['arch', '⌒ Arch'],
  ['wrap', '🌀 Wrap'],
];
/** Bulb sizes follow the zoom in steps, so pinching does not redraw every frame. */
const quantize = (k: number) => Math.pow(1.2, Math.round(Math.log(k) / Math.log(1.2)));

export function PhotoEditor(props: PhotoEditorProps) {
  const { display, view, photoUrl, selectedId, intent, night, draftBase } = props;
  // Night is a preview: the lights only, no cables, tags or connectors.
  const wiring = props.wiring && !night;
  const box = useRef<HTMLDivElement>(null);
  const [xf, setXf] = useState<Xf>({ x: 0, y: 0, k: 0.3 });
  const xfRef = useRef(xf);
  xfRef.current = xf;
  const [draft, setDraft] = useState<Pt[]>([]); // fractions, for draw and scale
  const [feet, setFeet] = useState('');
  /** What the measured line is, when picked from the size chips. */
  const [refName, setRefName] = useState<string | undefined>();
  /** The measured thing is on the house, or lying in the yard. */
  const [measureOn, setMeasureOn] = useState<'house' | 'yard'>('house');
  const [preview, setPreview] = useState<{ nodeId: string; placement: Placement } | null>(null);
  const [opts, setOpts] = useState<LightOpts | undefined>();
  /** Follow edges while drawing: snap taps to edges and trace the photo between them. */
  const [follow, setFollow] = useState(readFollow);
  const [edges, setEdges] = useState<EdgeMap | undefined>();
  /** Suggest the roof's long straight edges while drawing a run: one tap adds a whole edge. */
  const [suggest, setSuggest] = useState(readSuggest);
  /**
   * What each tap added, for "Undo point": `n` draft points (a traced stretch is several) and
   * `c` corners to count (a tapped suggested edge is two).
   */
  const [segs, setSegs] = useState<{ n: number; c: number }[]>([]);
  /** Drawing a shape (window outline, arch, wrap) instead of tapping along: its taps so far. */
  const [shapeMode, setShapeMode] = useState<DrawShape>('free');
  const [shapeTaps, setShapeTaps] = useState<Pt[]>([]);
  /** Drawing a mega tree: tap its top, then both sides of the base. */
  const fanMode = intent?.type === 'draw' && !!intent.area && !!draftBase && areaStyle(draftBase) === 'fan';
  /** Drawing started on an open female: the new run plugs in there. */
  const [snap, setSnap] = useState<{ parent: string; port: string } | undefined>();
  /** An inline female being slid along its run. */
  const [tapPreview, setTapPreview] = useState<{ runId: string; index: number; along: number } | null>(null);
  /** A run's plug being dragged: where it is now, and what it would plug into there. */
  const [plugGhost, setPlugGhost] = useState<{ runId: string; at: Pt; target?: PlugTarget } | null>(null);
  /**
   * The key to plugs and females, while Wiring is on: open for a few seconds when it first
   * shows, then folded to a small "?" (✕ folds it, remembered).
   */
  const [legendOpen, setLegendOpen] = useState(readLegend);
  const legendFolded = useRef(false);
  // Light options while drawing: open on wide screens, a tap away on phones.
  const [showStyle, setShowStyle] = useState(() => typeof window === 'undefined' || window.innerWidth >= 720);
  /** The photo (for the night look's CSS variables) and the dusk-to-night slider. */
  const photoRoot = useRef<HTMLDivElement>(null);
  const darkInput = useRef<HTMLInputElement>(null);
  const skyCanvas = useRef<HTMLCanvasElement>(null);
  const onNightLevel = props.onNightLevel;
  // Let go of the slider (or a key changes it): keep the level.
  useEffect(() => {
    const el = darkInput.current;
    if (!el || !onNightLevel) return;
    const keep = () => onNightLevel(Number(el.value) / 100);
    el.addEventListener('change', keep);
    return () => el.removeEventListener('change', keep);
  });
  /** Measure: the Google Maps lengths panel. */
  const [gmaps, setGmaps] = useState(false);

  // ---- Fit the photo into the box.
  const fit = () => {
    const el = box.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const k = Math.min(cw / view.width, ch / view.height);
    setXf({ k, x: (cw - view.width * k) / 2, y: (ch - view.height * k) / 2 });
  };
  useEffect(() => {
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
  }, [props.fitKey, view.id, view.width, view.height]);
  useEffect(() => {
    setDraft([]);
    setFeet('');
    setSnap(undefined);
    setSegs([]);
    // A column wrap starts in 🌀 Wrap (D85); anything else tapped along.
    setShapeMode(intent?.type === 'draw' && intent.shape ? intent.shape : 'free');
    setShapeTaps([]);
    setRefName(undefined);
    setGmaps(false);
    // "Add item here" from a spot's menu (D103): the strand starts where it was opened.
    if (intent?.type === 'draw' && intent.start && !intent.shape && !(intent.area && draftBase && areaStyle(draftBase) === 'fan')) {
      setDraft([intent.start]);
      setSegs([ONE]);
    }
    // New lights start with the look last chosen for that kind, so the house stays matching.
    setOpts(
      intent?.type === 'draw' && draftBase
        ? { ...lightOptsOf(draftBase), ...(intent.nodeId ? {} : lookFor(display, draftBase, !!(draftBase as { custom?: boolean }).custom)) }
        : undefined,
    );
  }, [intent]);

  // The photo's edges, worked out once per photo, when drawing with "Follow edges" or
  // "Suggest edges" on.
  useEffect(() => {
    if (intent?.type !== 'draw' || (!follow && !suggest) || !photoUrl) return;
    let live = true;
    setEdges(undefined);
    loadEdgeMap(photoUrl, view.width, view.height)
      .then((m) => live && setEdges(m))
      .catch(() => live && setEdges(undefined));
    return () => {
      live = false;
    };
  }, [intent?.type, follow || suggest, photoUrl, view.width, view.height]);

  // When the box changes size (details panel opens, phone rotates): re-fit if the photo was
  // fitted, otherwise keep the same spot in the middle.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let prev = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === prev.w && h === prev.h) return;
      const fitBefore = Math.min(prev.w / view.width, prev.h / view.height);
      const cur = xfRef.current;
      if (Math.abs(cur.k - fitBefore) < 1e-3 * fitBefore + 1e-6) fit();
      else setXf({ ...cur, x: cur.x + (w - prev.w) / 2, y: cur.y + (h - prev.h) / 2 });
      prev = { w, h };
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view.id, view.width, view.height]);

  const toImage = (clientX: number, clientY: number): Pt => {
    const r = box.current!.getBoundingClientRect();
    const { x, y, k } = xfRef.current;
    return [(clientX - r.left - x) / k, (clientY - r.top - y) / k];
  };
  const inPhoto = (p: Pt) => p[0] >= 0 && p[1] >= 0 && p[0] <= view.width && p[1] <= view.height;

  // ---- Background gestures: pan, pinch, wheel; a tap acts on the current intent.
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; moved: boolean; pinch?: { d0: number; mid: Pt; xf: Xf }; pan?: Xf } | null>(null);

  // ---- Magnifier: press and hold while placing a point; slide to fine-tune; lift to place.
  const [loupe, setLoupe] = useState<{ x: number; y: number; img: Pt } | null>(null);
  const hold = useRef<{ id: number; timer: number; start: Pt; active: boolean } | null>(null);
  const placing = intent?.type === 'draw' || intent?.type === 'scale' || intent?.type === 'place' || intent?.type === 'splice';
  const loupeAt = (clientX: number, clientY: number) => {
    const r = box.current!.getBoundingClientRect();
    setLoupe({ x: clientX - r.left, y: clientY - r.top, img: toImage(clientX, clientY) });
  };
  const endHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
    setLoupe(null);
  };
  const holdDown = (e: RPointerEvent) => {
    if (otherButton(e)) return;
    if (!placing || !e.isPrimary || ptrs.current.size > 0) {
      if (hold.current && !hold.current.active) endHold(); // a second finger: pinch, not hold
      return;
    }
    const { clientX, clientY, pointerId } = e;
    const timer = window.setTimeout(() => {
      if (!hold.current || hold.current.id !== pointerId) return;
      hold.current.active = true;
      loupeAt(clientX, clientY);
    }, 350);
    hold.current = { id: pointerId, timer, start: [clientX, clientY], active: false };
  };
  const holdMove = (e: RPointerEvent) => {
    const h = hold.current;
    if (!h || h.id !== e.pointerId) return;
    if (released(e)) {
      endHold(); // the button came up where we didn't see it: place nothing
      return;
    }
    if (h.active) {
      e.stopPropagation(); // no panning or dragging while magnifying
      loupeAt(e.clientX, e.clientY);
    } else if (Math.hypot(e.clientX - h.start[0], e.clientY - h.start[1]) > TAP_SLOP) endHold();
  };
  const holdUp = (e: RPointerEvent) => {
    const h = hold.current;
    if (!h || h.id !== e.pointerId) return;
    if (h.active) {
      // Place the point under the crosshair instead of whatever the press started.
      e.stopPropagation();
      ptrs.current.delete(e.pointerId);
      gesture.current = null;
      drag.current = null;
      sockDrag.current = null;
      setPreview(null);
      tapAt(toImage(e.clientX, e.clientY));
    }
    endHold();
  };

  // ---- The menu (D103): right-click, or press and hold on a phone, on an item, a female or a spot.
  const menuTargetAt = (el: Element, x: number, y: number): MenuTarget | undefined => {
    const tagged = el.closest('[data-menu]')?.getAttribute('data-menu');
    if (tagged?.startsWith('node:')) return display.nodes[tagged.slice(5)] ? { kind: 'node', id: tagged.slice(5) } : undefined;
    if (tagged?.startsWith('socket:')) {
      const [, parent, port, index] = tagged.split(':');
      return { kind: 'socket', parent, port, index: index ? Number(index) : undefined };
    }
    // Only the photo itself: not the buttons and notes over it.
    if (!el.closest('.photo-stage')) return undefined;
    const p = toImage(x, y);
    return inPhoto(p) ? { kind: 'photo', at: toFrac(p, view) } : undefined;
  };
  const menuHold = useHold((el, x, y) => {
    const t = props.onMenu && menuTargetAt(el, x, y);
    if (!t) return false;
    // The finger stays down under the menu: forget the press as a pan, drag or tap.
    forgetPress();
    props.onMenu!(t, { x, y });
  }, !!props.onMenu && !intent);
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault(); // never the browser's own menu over the photo
    // A right-click, or Ctrl-click on a Mac, is never a pan, drag or tap (D105). Its button may
    // come up over the menu, or not reach the page at all.
    if ((e.nativeEvent as Partial<PointerEvent>).pointerType !== 'touch') forgetPress(e.currentTarget as HTMLElement);
    if (!props.onMenu || intent || menuHold.fired()) return;
    // The photo holds on to the pointer while pressed: ask what is really under it.
    const el = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target instanceof Element ? e.target : null);
    const t = el && menuTargetAt(el, e.clientX, e.clientY);
    if (t) props.onMenu(t, { x: e.clientX, y: e.clientY });
  };

  const onDown = (e: RPointerEvent) => {
    if (otherButton(e)) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 1) gesture.current = { startX: e.clientX, startY: e.clientY, moved: false, pan: xfRef.current };
    else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const r = box.current!.getBoundingClientRect();
      gesture.current = {
        startX: 0,
        startY: 0,
        moved: true,
        pinch: { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top], xf: xfRef.current },
      };
    }
  };
  const onMove = (e: RPointerEvent) => {
    if (!ptrs.current.has(e.pointerId) || !gesture.current) return;
    if (released(e)) {
      forgetPointer(e.pointerId);
      return;
    }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g.pinch && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()];
      const r = box.current!.getBoundingClientRect();
      const mid: Pt = [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top];
      const k = clampK(g.pinch.xf.k * (Math.hypot(a.x - b.x, a.y - b.y) / g.pinch.d0));
      const ix = (g.pinch.mid[0] - g.pinch.xf.x) / g.pinch.xf.k;
      const iy = (g.pinch.mid[1] - g.pinch.xf.y) / g.pinch.xf.k;
      setXf({ k, x: mid[0] - ix * k, y: mid[1] - iy * k });
      return;
    }
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) > TAP_SLOP) g.moved = true;
    if (g.moved && g.pan) setXf({ ...g.pan, x: g.pan.x + dx, y: g.pan.y + dy });
  };
  const onUp = (e: RPointerEvent) => {
    const g = gesture.current;
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size) return;
    gesture.current = null;
    const line = drag.current?.passive ? drag.current : null;
    if (line) drag.current = null;
    if (!g || g.moved) return;
    if (line) {
      // A tap on a light line: as a tap on any item (select it, plug into it, tick it…).
      drag.current = line;
      endDrag(e);
      return;
    }
    tapAt(toImage(e.clientX, e.clientY));
  };
  /** A press that ended without a lift we could act on (cancelled, capture lost): no tap. */
  const forgetPointer = (id: number) => {
    if (!ptrs.current.delete(id) || ptrs.current.size) return;
    gesture.current = null;
    if (drag.current?.passive) drag.current = null;
  };
  /** Forget every press on the photo: as a pan, a pinch, a drag or a tap. */
  const forgetPress = (el?: HTMLElement) => {
    for (const id of ptrs.current.keys()) if (el?.hasPointerCapture(id)) el.releasePointerCapture(id);
    ptrs.current.clear();
    gesture.current = null;
    drag.current = null;
    sockDrag.current = null;
    plugDrag.current = null;
    setPreview(null);
    setTapPreview(null);
    setPlugGhost(null);
  };
  const onWheel = (e: React.WheelEvent) => {
    const r = box.current!.getBoundingClientRect();
    const { x, y, k } = xfRef.current;
    const nk = clampK(k * Math.exp(-e.deltaY * 0.0015));
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    setXf({ k: nk, x: mx - ((mx - x) / k) * nk, y: my - ((my - y) / k) * nk });
  };
  const clampK = (k: number) => {
    const el = box.current;
    const fitK = el ? Math.min(el.clientWidth / view.width, el.clientHeight / view.height) : 0.2;
    return Math.min(4, Math.max(fitK * 0.5, k));
  };

  /** Shape taps → the draft: the generated outline, arch or wrap once complete. */
  const applyShapeTaps = (taps: Pt[]) => {
    setShapeTaps(taps);
    setSegs(taps.map(() => ONE));
    if (fanMode) {
      setDraft(taps);
      return;
    }
    const sh = shapeMode as Exclude<DrawShape, 'free'>;
    const made = taps.length >= SHAPE_TAPS[sh] ? shapePoints(sh, taps.map((t) => toPx(t, view))) : undefined;
    setDraft(made ? made.map((x) => toFrac(x, view)) : taps);
  };

  const tapAt = (p: Pt) => {
    if (!intent) {
      props.onSelect(undefined);
      return;
    }
    if (!inPhoto(p)) return;
    const f = toFrac(p, view);
    const u = 1 / xfRef.current.k;
    if (intent.type === 'place') props.onPlacePoint(intent, f);
    else if (intent.type === 'draw' && (fanMode || shapeMode !== 'free')) {
      // Shapes: collect their taps (snapped to edges when following them), then make the run.
      const map = follow ? edges : undefined;
      const q = map ? snapPoint(map, p, 16 * u) : p;
      const need = fanMode ? 3 : SHAPE_TAPS[shapeMode as Exclude<DrawShape, 'free'>];
      applyShapeTaps(shapeTaps.length >= need ? [toFrac(q, view)] : [...shapeTaps, toFrac(q, view)]);
    } else if (intent.type === 'draw') {
      // Starting on an open female (the end of the last strand) plugs the new one in there.
      const s = draft.length ? undefined : nearestOpenSocket(display, view, p, 24 * u, intent.nodeId);
      const map = follow ? edges : undefined;
      if (s) {
        setSnap({ parent: s.parent, port: s.port });
        setDraft([toFrac(s.at, view)]);
        setSegs([ONE]);
      } else {
        // Snap the tap onto an edge, and follow the edge from the last point. The run ends on
        // the edge near the tap; from the first tap it may also start a little to the side, so
        // it stays on one edge (not when it starts on a socket: that end is plugged in).
        const r = 16 * u;
        if (!map || !draft.length) {
          const q = map ? snapPoint(map, p, r) : p;
          setDraft((d) => [...d, toFrac(q, view)]);
          setSegs((sg) => [...sg, ONE]);
        } else {
          const f = followEdge(map, toPx(draft[draft.length - 1], view), p, r, { freeStart: draft.length === 1 && !snap });
          const pts = f.points.map((x) => toFrac(x, view));
          setDraft((d) => (d.length === 1 && !snap ? [toFrac(f.start, view), ...pts] : [...d, ...pts]));
          setSegs((sg) => [...sg, { n: pts.length, c: 1 }]);
        }
      }
    } else if (intent.type === 'scale') setDraft((d) => (d.length >= 2 ? [f] : [...d, f]));
    else if (intent.type === 'splice') {
      const n = display.nodes[intent.nodeId];
      const pl = n?.placements?.[view.id];
      if (pl?.kind !== 'path') return;
      const near = nearestOnPolyline(shapePx(pl, view, n.smooth)!, p);
      if (Math.hypot(near.at[0] - p[0], near.at[1] - p[1]) <= 30 * u) props.onSplice(intent.nodeId, near.along);
    }
  };

  /** A suggested edge tapped: add the whole edge to the run (one step for "Undo point"). */
  const addSuggestion = (seg: RoofSegment) => {
    const last = draft.length ? toPx(draft[draft.length - 1], view) : undefined;
    const pts = segmentToAdd(seg, last, 24 / xfRef.current.k).map((x) => toFrac(x, view));
    setDraft((d) => [...d, ...pts]);
    setSegs((sg) => [...sg, { n: pts.length, c: pts.length }]);
  };

  // ---- Marker and vertex drags (commit on release; a tap selects).
  // A whole light line or bush never moves by dragging (too easy to do by accident while
  // panning or zooming on a phone): a press on it pans and pinches like the photo, and a tap
  // selects it. Its points move one at a time once selected, or "Redraw on photo".
  const drag = useRef<{ id: string; start: Pt; base: Placement; vertex?: number; moved: boolean; passive?: boolean } | null>(null);
  const startDrag = (e: RPointerEvent, nodeId: string, base: Placement, vertex?: number) => {
    if (otherButton(e)) return;
    if (base.kind !== 'point' && vertex === undefined) {
      // Let the photo have the gesture; its pointer-up decides whether this was a tap.
      drag.current = { id: nodeId, start: [e.clientX, e.clientY], base, moved: false, passive: true };
      return;
    }
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { id: nodeId, start: [e.clientX, e.clientY], base, vertex, moved: false };
  };
  const moveDrag = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.passive) return;
    if (released(e)) {
      drag.current = null;
      setPreview(null);
      return;
    }
    const dx = (e.clientX - d.start[0]) / xfRef.current.k;
    const dy = (e.clientY - d.start[1]) / xfRef.current.k;
    if (!d.moved && Math.hypot(e.clientX - d.start[0], e.clientY - d.start[1]) <= TAP_SLOP) return;
    if (intent) return; // no dragging while placing, drawing, measuring or plugging in
    d.moved = true;
    const shift = (q: Pt): Pt => toFrac([q[0] * view.width + dx, q[1] * view.height + dy], view);
    let next: Placement;
    if (d.base.kind === 'point') {
      const [x, y] = shift([d.base.x, d.base.y]);
      next = { kind: 'point', x, y };
    } else {
      const post = d.base.kind === 'path' && d.base.wrap && d.vertex !== undefined ? wrapAxis(d.base.points.map((q) => toPx(q, view))) : undefined;
      if (post) {
        // A wrap has two handles, the bottom and top of its post: the spiral follows (D88).
        const end = (q: Pt): Pt => [q[0] + dx, q[1] + dy];
        const [b, t] = d.vertex === 0 ? [end(post.bottom), post.top] : [post.bottom, end(post.top)];
        next = { kind: 'path', points: wrapPoints(b, t, post.width).map((q) => toFrac(q, view)), wrap: true };
      } else {
        const points = d.vertex !== undefined ? d.base.points.map((q, i) => (i === d.vertex ? shift(q) : q)) : d.base.points.map(shift);
        next = d.base.kind === 'path' && d.base.wrap ? { kind: 'path', points, wrap: true } : { kind: d.base.kind, points };
      }
    }
    setPreview({ nodeId: d.id, placement: next });
  };
  const endDrag = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    e.stopPropagation();
    if (d.moved && preview && preview.nodeId === d.id) props.onMovePlacement(d.id, preview.placement);
    else if (!d.moved) {
      if (intent?.type === 'move') {
        if (d.id !== intent.nodeId && !props.blocked?.has(d.id)) {
          if (spliceable(display.nodes[d.id])) {
            // A zip cord: a female goes where the item is nearest (see plugIntoCord).
            props.onPlugInto(intent.nodeId, d.id, undefined);
          } else {
            // On a run, the nearest open female to where you tapped.
            const at = toImage(e.clientX, e.clientY);
            const open = (runSocketSpots(display, d.id, view) ?? []).filter((x) => !x.childId);
            const near = open.sort((a, b) => Math.hypot(a.at[0] - at[0], a.at[1] - at[1]) - Math.hypot(b.at[0] - at[0], b.at[1] - at[1]))[0];
            props.onPlugInto(intent.nodeId, d.id, near?.port);
          }
        }
      } else if (intent?.type === 'connect') {
        if (d.id !== intent.parentId) props.onConnect(intent, d.id);
      } else if (intent?.type === 'install') {
        props.onToggleInstalled(d.id);
      } else if (intent?.type === 'draw' || intent?.type === 'scale' || intent?.type === 'place' || intent?.type === 'splice') {
        // Taps on top of markers still count as photo taps in these modes.
        tapAt(toImage(e.clientX, e.clientY));
      } else props.onSelect(d.id);
    }
    setPreview(null);
  };

  // ---- Females on runs: tap to plug something in, drag an inline one along its run.
  const sockDrag = useRef<{ runId: string; port: string; index?: number; childId?: string; start: Pt; moved: boolean } | null>(null);
  const sockDown = (e: RPointerEvent, runId: string, spot: { port: string; index?: number; childId?: string }) => {
    if (otherButton(e)) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    sockDrag.current = { runId, port: spot.port, index: spot.index, childId: spot.childId, start: [e.clientX, e.clientY], moved: false };
  };
  const sockMove = (e: RPointerEvent) => {
    const s = sockDrag.current;
    if (s && released(e)) {
      sockDrag.current = null;
      setTapPreview(null);
      return;
    }
    if (!s || intent || s.index === undefined) return;
    if (!s.moved && Math.hypot(e.clientX - s.start[0], e.clientY - s.start[1]) <= TAP_SLOP) return;
    s.moved = true;
    const n = display.nodes[s.runId];
    const pl = n?.placements?.[view.id];
    if (pl?.kind !== 'path') return;
    setTapPreview({ runId: s.runId, index: s.index, along: nearestOnPolyline(shapePx(pl, view, n.smooth)!, toImage(e.clientX, e.clientY)).along });
  };
  const sockUp = (e: RPointerEvent) => {
    const s = sockDrag.current;
    sockDrag.current = null;
    if (!s) return;
    e.stopPropagation();
    if (s.moved && tapPreview && s.index !== undefined) props.onMoveTap(s.runId, s.index, tapPreview.along);
    else if (!s.moved) {
      if (intent?.type === 'move') {
        if (s.runId !== intent.nodeId && !props.blocked?.has(s.runId)) props.onPlugInto(intent.nodeId, s.runId, s.port);
      } else if (intent?.type === 'connect') {
        if (s.runId !== intent.parentId) props.onConnect(intent, s.runId);
      } else if (intent) tapAt(toImage(e.clientX, e.clientY));
      else if (s.childId) props.onSelect(s.childId);
      else props.onSocketTap(s.runId, s.port);
    }
    setTapPreview(null);
  };

  // ---- A run's plug (male end): drag it onto an outlet, splitter or open female to plug it in;
  // a tap asks what it plugs into.
  const plugDrag = useRef<{ runId: string; start: Pt; moved: boolean } | null>(null);
  const plugTargetAt = (runId: string, p: Pt): PlugTarget | undefined => {
    const k = xfRef.current.k;
    const blocked = subtreeIds(display, runId); // itself, and what it powers
    let best: { t: PlugTarget; d: number } | undefined;
    const consider = (t: PlugTarget, d: number, max: number) => {
      if (d <= max && (!best || d < best.d)) best = { t, d };
    };
    for (const n of Object.values(display.nodes)) {
      if (blocked.has(n.id)) continue;
      const pl = n.placements?.[view.id];
      if (pl?.kind === 'point' && n.kind !== 'load') {
        const at = toPx([pl.x, pl.y], view);
        const free = freeOutlets(display, n);
        const name = free === undefined || free === 0 ? n.id : `${n.id} · ${free} free`;
        consider({ id: n.id, at, name, full: free === 0 }, Math.hypot(at[0] - p[0], at[1] - p[1]), 28 / k);
      } else if (pl?.kind === 'path') {
        for (const sp of runSocketSpots(display, n.id, view) ?? []) {
          if (sp.childId) continue;
          consider({ id: n.id, port: sp.port, at: sp.at, name: `${n.id} ${prettyPort(sp.port)}` }, Math.hypot(sp.at[0] - p[0], sp.at[1] - p[1]), 24 / k);
        }
        if (spliceable(n)) {
          // A zip cord: a new female goes in where it is plugged.
          const near = nearestOnPolyline(shapePx(pl, view, n.smooth)!, p);
          consider({ id: n.id, at: near.at, name: `${n.id} (new female)` }, Math.hypot(near.at[0] - p[0], near.at[1] - p[1]), 16 / k);
        }
      }
    }
    return best?.t;
  };
  const plugDown = (e: RPointerEvent, runId: string) => {
    if (intent || otherButton(e)) return; // while placing, drawing or plugging in, taps go to the photo
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    plugDrag.current = { runId, start: [e.clientX, e.clientY], moved: false };
  };
  const plugMove = (e: RPointerEvent) => {
    const g = plugDrag.current;
    if (!g) return;
    if (released(e)) {
      plugDrag.current = null;
      setPlugGhost(null);
      return;
    }
    if (!g.moved && Math.hypot(e.clientX - g.start[0], e.clientY - g.start[1]) <= TAP_SLOP) return;
    g.moved = true;
    e.stopPropagation();
    const at = toImage(e.clientX, e.clientY);
    setPlugGhost({ runId: g.runId, at, target: plugTargetAt(g.runId, at) });
  };
  const plugUp = (e: RPointerEvent) => {
    const g = plugDrag.current;
    plugDrag.current = null;
    if (!g) return;
    e.stopPropagation();
    setPlugGhost(null);
    if (!g.moved) {
      if (props.onStartPlug) props.onStartPlug(g.runId);
      else props.onSelect(g.runId);
      return;
    }
    const t = plugTargetAt(g.runId, toImage(e.clientX, e.clientY));
    if (t && !t.full) props.onPlugInto(g.runId, t.id, t.port);
  };

  // ---- Data to draw (a drag in progress shows where it will land, cables included).
  const live = useMemo(() => {
    if (!preview || !display.nodes[preview.nodeId]) return display;
    const n = display.nodes[preview.nodeId];
    return { ...display, nodes: { ...display.nodes, [n.id]: { ...n, placements: { ...n.placements, [view.id]: preview.placement } } } };
  }, [display, preview, view.id]);
  const placed = useMemo(() => {
    const out: { node: DisplayNode; placement: Placement }[] = [];
    for (const n of Object.values(live.nodes)) {
      const p = n.placements?.[view.id];
      if (p) out.push({ node: n, placement: p });
    }
    // Bushes underneath, then runs, markers on top; the selected item last.
    const layer = (p: Placement) => (p.kind === 'area' ? 0 : p.kind === 'path' ? 1 : 2);
    return out.sort((a, b) => layer(a.placement) - layer(b.placement) || Number(a.node.id === selectedId) - Number(b.node.id === selectedId));
  }, [live, view.id, selectedId]);
  const mutedTie = (id: string) => !!props.tieGuide && !!props.tieFilter && !night && (live.nodes[id]?.kind === 'outlet' ? live.nodes[id].tieColor : tiesFor(live,id)?.color) !== props.tieFilter;
  const lines = useMemo(() => (wiring ? wiringLines(live, view) : []), [live, view, wiring]);
  // Where things go on to other photos (D89): with Wiring on, or for the selected item.
  const photoLinks = useMemo(() => {
    if (night || (!wiring && !selectedId) || (props.display.views?.length ?? 0) < 2) return [];
    const all = crossPhotoLinks(live, view);
    return wiring ? all : all.filter((l) => l.nodeId === selectedId || l.otherId === selectedId);
  }, [live, view, wiring, selectedId, night, props.display.views?.length]);
  /** A run drawn in parts: the feet of all its parts, for its tag on this part. */
  const wholeFt = (id: string) => {
    const n = live.nodes[id];
    return runParts(n)?.includes(view.id) ? { ft: partsLengthFt(live, n)!.ft } : undefined;
  };
  // Plugs and females to show: on every run while Wiring is on or while plugging in or drawing,
  // otherwise on the selected run.
  const sockets = useMemo(() => {
    if (night && !intent) return [];
    const all = intent?.type === 'move' || intent?.type === 'connect' || intent?.type === 'draw' || (wiring && !intent);
    const only = intent?.type === 'splice' ? intent.nodeId : !intent ? selectedId : undefined;
    const out: { runId: string; spots: NonNullable<ReturnType<typeof runSocketSpots>>; plug?: [Pt, Pt]; joined?: boolean }[] = [];
    for (const n of Object.values(live.nodes)) {
      if (!all && n.id !== only) continue;
      const spots = runSocketSpots(live, n.id, view) ?? [];
      const pl = n.placements?.[view.id];
      // The plug (male) end of a run: its first point, pointing away from the run. A later part
      // of a run drawn in parts has none: it carries on from its photo before (D89).
      const parts = runParts(n);
      const later = !!parts && parts.includes(view.id) && parts[0] !== view.id;
      const shape = pl?.kind === 'path' && !later ? shapePx(pl, view, n.smooth) : undefined;
      const plug: [Pt, Pt] | undefined = shape && shape.length > 1 ? [shape[0], shape[1]] : undefined;
      if (spots.length || plug) out.push({ runId: n.id, spots, plug });
    }
    // A strand plugged into the female where it starts (end to end) shows one joined connector
    // there, not its plug drawn over the female.
    const near = 0.012 * Math.max(view.width, view.height);
    for (const r of out) {
      const parent = r.plug && powerParent(live, r.runId);
      if (!parent || !r.plug) continue;
      const spot = (out.find((o) => o.runId === parent.from)?.spots ?? runSocketSpots(live, parent.from, view) ?? []).find((sp) => sp.childId === r.runId);
      if (spot && Math.hypot(spot.at[0] - r.plug[0][0], spot.at[1] - r.plug[0][1]) <= near) r.joined = true;
    }
    return out;
  }, [live, view, intent, selectedId, wiring, night]);
  const joinedRuns = useMemo(() => new Set(sockets.filter((r) => r.joined).map((r) => r.runId)), [sockets]);
  // The selected run: its path (for the arrows showing which way power flows) and its connectors (labelled).
  const selectedShape = useMemo(() => {
    const n = selectedId ? live.nodes[selectedId] : undefined;
    const pl = n?.placements?.[view.id];
    return n && pl?.kind === 'path' ? shapePx(pl, view, n.smooth) : undefined;
  }, [live, selectedId, view]);
  const selectedConn = !intent && selectedId ? sockets.find((r) => r.runId === selectedId) : undefined;
  // Items placed as points (inflatables, props, splitters, timers): a plug beside each, to drag
  // onto what it plugs into (amber when not plugged in yet); splitters say how many outlets are free.
  const itemPlugs = useMemo(() => {
    if (intent) return [];
    const r = 17 / xf.k;
    return placed.flatMap(({ node, placement }) => {
      if (placement.kind !== 'point' || !hasPlug(node) || night || (!wiring && node.id !== selectedId)) return [];
      const c = toPx([placement.x, placement.y], view);
      return [{ id: node.id, center: c, at: [c[0] + 0.95 * r, c[1] + 0.95 * r] as Pt, loose: !powerParent(live, node.id) }];
    });
  }, [placed, intent, wiring, selectedId, view, live, xf.k, night]);
  const freeBadges = useMemo(() => {
    if (intent && intent.type !== 'move') return [];
    if (!intent && !wiring) return [];
    return placed.flatMap(({ node, placement }) => {
      if (placement.kind !== 'point' || node.id === (intent?.type === 'move' ? intent.nodeId : undefined)) return [];
      const free = freeOutlets(live, node);
      return free === undefined ? [] : [{ id: node.id, at: toPx([placement.x, placement.y], view), free }];
    });
  }, [placed, intent, wiring, view, live]);
  /** Where a dragged plug starts: a run's first point, or an item's plug. */
  const plugFrom = (id: string): Pt | undefined => sockets.find((r) => r.runId === id)?.plug?.[0] ?? itemPlugs.find((p) => p.id === id)?.at;
  const photoBulbs = useMemo(() => bulbTally(display, view.id), [display, view.id]);
  const keyShown = wiring && !intent && (sockets.length > 0 || itemPlugs.length > 0);
  useEffect(() => {
    if (!keyShown || !legendOpen || legendFolded.current) return;
    const t = window.setTimeout(() => {
      legendFolded.current = true;
      setLegendOpen(false);
      // Shown open once; after that it waits behind its "?" so the photo stays clear (D97).
      try {
        localStorage.setItem(LEGEND_KEY, '0');
      } catch {
        // private mode: this visit only
      }
    }, 7000);
    return () => window.clearTimeout(t);
  }, [keyShown, legendOpen]);

  const k = xf.k;
  const u = 1 / k; // one screen pixel in photo pixels
  // Short tags (the ID; the selected one says more) and smaller connectors, on a phone or a
  // computer, until zoomed well in.
  const compact = view.width * k < ((box.current?.clientWidth ?? 1000) < 720 ? 1100 : 1700);
  const cu = compact ? u * 0.8 : u;
  const ub = 1 / quantize(k);
  const markerR = 17 * u;
  const drawPx = draft.map((p) => toPx(p, view));
  const movingId = intent?.type === 'move' ? intent.nodeId : undefined;
  // Install mode: what is on this photo, in plug-in order, and the next one to put up.
  const install = useMemo(() => {
    if (intent?.type !== 'install') return undefined;
    const steps = installSteps(display, { viewId: view.id }).filter((st) => st.onPhoto);
    return { steps, done: steps.filter((st) => st.done).length, next: steps.find((st) => !st.done) };
  }, [intent, display, view.id]);
  const plugTarget =
    (intent?.type === 'place' || intent?.type === 'draw') && intent.target
      ? intent.target.parent
      : intent?.type === 'splice'
        ? intent.nodeId
        : intent?.type === 'connect'
          ? intent.parentId
          : install?.next?.id;

  const scalePx = intent?.type === 'scale' && draft.length === 2 ? drawPx : null;
  const scaleFeet = Number(feet);
  const spread = view.measures ? measureSpread(view.measures, view) : undefined;

  const drawing = intent?.type === 'draw' ? intent : undefined;
  const draftNode = drawing && draftBase ? { ...draftBase, ...(opts ?? {}) } : undefined;
  const draftPlacement: Placement | undefined =
    drawing && draft.length >= (drawing.area ? 3 : 2)
      ? drawing.area
        ? { kind: 'area', points: draft }
        : { kind: 'path', points: draft, ...(!fanMode && shapeMode === 'wrap' ? { wrap: true } : {}) }
      : undefined;
  const corners = segs.reduce((sum, sg) => sum + sg.c, 0);
  /** Drawing a run by tapping along (not a bush, a shape or a mega tree). */
  const freeRun = !!drawing && !drawing.area && !fanMode && shapeMode === 'free';
  // Suggested edges: the photo's best roof edges, less the ones already drawn (on this run or
  // another one on this photo).
  const suggestions = useMemo(() => {
    if (!freeRun || !suggest || !edges) return [];
    const tol = Math.max(14, 0.012 * view.width);
    const runs = placed.flatMap(({ node, placement }) =>
      placement.kind === 'path' && node.id !== drawing?.nodeId ? [shapePx(placement, view, node.smooth) ?? []] : [],
    );
    if (drawPx.length > 1) runs.push(drawPx);
    const covered = (s: RoofSegment) =>
      runs.some((line) =>
        [s.a, [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2] as Pt, s.b].every((q) => {
          const n = nearestOnPolyline(line, q).at;
          return Math.hypot(n[0] - q[0], n[1] - q[1]) <= tol;
        }),
      );
    return roofSegments(edges, 10).filter((s) => !covered(s));
  }, [freeRun, suggest, edges, placed, draft, view]);

  // One glass and one halo gradient per bulb colour in use.
  const colors = useMemo(() => {
    const set = new Set<string>();
    for (const { node, placement } of placed) if (placement.kind !== 'point') bulbColors(node).forEach((c) => set.add(c));
    if (draftNode) bulbColors(draftNode).forEach((c) => set.add(c));
    return [...set];
  }, [placed, draftNode?.bulbColors?.join(), draftNode?.label]);
  const grad = (c: string) => `bc${Math.max(0, colors.indexOf(c))}`;

  const lightsProps = (node: LightNode, placement: Placement) => ({
    node,
    placement,
    view,
    u,
    ub,
    night,
    grad,
    // The selected run's zip ties ride on its tag, clear of the cords' labels round its plug (D106).
    guideColor: props.tieGuide && !night && !live.nodes[node.id]?.retired ? tieHex(tiesFor(live, node.id)?.color) : undefined,
    ties: !intent && !night && !live.nodes[node.id]?.retired && !mutedTie(node.id) && (node.id === selectedId || (props.tieGuide && view.width * k >= 750)) ? tiesFor(live, node.id) : undefined,
  });

  return (
    <div ref={photoRoot} className={`photo${night ? ' night' : ''}`} style={night ? nightStyle(props.nightLevel ?? DEFAULT_NIGHT_LEVEL) : undefined}>
      <div
        className={`photo-box${intent ? ' armed' : ''}`}
        ref={box}
        onPointerDownCapture={(e) => {
          menuHold.handlers.onPointerDownCapture(e);
          holdDown(e);
        }}
        onPointerMoveCapture={(e) => {
          menuHold.handlers.onPointerMoveCapture(e);
          holdMove(e);
        }}
        onPointerUpCapture={(e) => {
          menuHold.handlers.onPointerUpCapture(e);
          if (!e.isPropagationStopped()) holdUp(e);
        }}
        onPointerCancelCapture={(e) => {
          menuHold.handlers.onPointerCancelCapture(e);
          endHold();
        }}
        onClickCapture={menuHold.handlers.onClickCapture}
        onContextMenu={onContextMenu}
        onMouseDown={noAutoscroll}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={(e) => forgetPointer(e.pointerId)}
        onLostPointerCapture={(e) => forgetPointer(e.pointerId)}
        onWheel={onWheel}
        role="application"
        aria-label={`Photo: ${view.name}. Drag to pan, pinch or scroll to zoom.`}
      >
        <div className="photo-stage" style={{ transform: `translate(${xf.x}px, ${xf.y}px) scale(${k})`, width: view.width, height: view.height }}>
          {photoUrl ? <img src={photoUrl} alt="" width={view.width} height={view.height} draggable={false} /> : <div className="photo-missing">Loading photo…</div>}
          {night && <NightSky ref={skyCanvas} view={view} level={props.nightLevel ?? DEFAULT_NIGHT_LEVEL} />}
          <svg className="photo-svg" width={view.width} height={view.height} viewBox={`0 0 ${view.width} ${view.height}`}>
            <BulbDefs colors={colors} />

            {placed.map(({ node, placement }) =>
              placement.kind === 'area' ? (
                <Lights
                  key={node.id}
                  {...lightsProps(node, placement)}
                  hideLabel={night || intent?.type === 'scale'}
                  compact={compact}
                  selected={node.id === selectedId}
                  editable={node.id === selectedId && !intent}
                  dim={mutedTie(node.id) || (!!movingId && (node.id === movingId || !!props.blocked?.has(node.id)))}
                  target={(!!movingId && node.id !== movingId && !props.blocked?.has(node.id)) || node.id === plugTarget}
                  onDown={(e, vertex) => startDrag(e, node.id, placement, vertex)}
                  onMove={moveDrag}
                  onUp={endDrag}
                />
              ) : null,
            )}

            {lines.map((l) => {
              const hot = selectedId === l.childId || selectedId === l.parentId || (!!selectedId && l.via.includes(selectedId));
              const d = cablePath(l.from, l.to);
              const sag = Math.min(Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]) * 0.18, 400);
              const mid: Pt = [(l.from[0] + l.to[0]) / 2, (l.from[1] + l.to[1]) / 2 + sag / 2];
              const len = l.lengthFt !== undefined && hot ? `~${Math.round(l.lengthFt)} ft` : '';
              // A cord that no longer reaches says so, always.
              const via = l.short
                ? compact && !hot
                  ? `${l.via.join(', ')} ⚠`
                  : `${l.via.join(', ')} · ${l.short.have} ft, needs ~${l.short.need}`
                : [l.via.join(', '), len].filter(Boolean).join(' · ');
              const tag = l.via[0];
              const markedCord = props.tieGuide && !night && tag && l.via.length === 1 ? tieHex(tiesFor(live, tag)?.color) : undefined;
              return (
                <g key={`w-${l.childId}`} opacity={(l.via.length ? l.via : [l.childId]).every(mutedTie) ? 0.16 : 1} className={`cable${hot ? ' hot' : ''}${l.short ? ' short' : ''}`} pointerEvents="none">
                  {/* A light edge, a dark edge, then the cord's colour: it shows on grass, brick and shingles (D88). */}
                  <path d={d} fill="none" stroke={hot ? '#f59e0b' : 'rgba(255,255,255,0.85)'} strokeWidth={(hot ? 8.4 : 7.4) * u} strokeLinecap="round" />
                  <path d={d} fill="none" stroke="rgba(15,23,42,0.8)" strokeWidth={5 * u} strokeLinecap="round" />
                  <path
                    className="wire-line"
                    data-wire={`${l.parentId}>${l.childId}`}
                    d={d}
                    fill="none"
                    stroke={markedCord ?? l.color}
                    strokeWidth={3.2 * u}
                    strokeLinecap="round"
                  />
                  {l.short && <path d={d} fill="none" stroke="#dc2626" strokeWidth={3.2 * u} strokeDasharray={`${6 * u} ${5 * u}`} strokeLinecap="round" />}
                  <rect x={l.from[0] - 3.5 * u} y={l.from[1] - 3.5 * u} width={7 * u} height={7 * u} rx={1.5 * u} fill={l.color} stroke="rgba(0,0,0,0.7)" strokeWidth={u} />
                  {via && (
                    <g
                      transform={`translate(${mid[0]} ${mid[1]})`}
                      pointerEvents={tag && !intent ? 'auto' : 'none'}
                      className={tag ? 'cable-tag' : undefined}
                      role={tag ? 'button' : undefined}
                      aria-label={tag ? (l.short ? `${tag} is too short: ${l.short.have} ft, needs about ${l.short.need} ft` : `Select ${tag}`) : undefined}
                      onPointerDown={(e) => tag && e.stopPropagation()}
                      onPointerUp={(e) => {
                        if (!tag) return;
                        e.stopPropagation();
                        props.onSelect(tag);
                      }}
                    >
                      <rect
                        x={-(via.length * 3.7 + 6) * u}
                        y={-8 * u}
                        width={(via.length * 7.4 + 12) * u}
                        height={15 * u}
                        rx={4 * u}
                        fill={l.short ? '#fee2e2' : 'rgba(255,255,255,0.92)'}
                        stroke={l.short ? '#dc2626' : l.color}
                        strokeWidth={(l.short ? 1.5 : 1) * u}
                      />
                      <text y={3.5 * u} fontSize={10.5 * u} textAnchor="middle" fontWeight={700} fill={l.short ? '#7f1d1d' : '#0f172a'} fontFamily="ui-monospace, Menlo, monospace">
                        {via}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {placed.map(({ node, placement }) =>
              placement.kind === 'path' ? (
                <Lights
                  key={node.id}
                  {...lightsProps(node, placement)}
                  whole={wholeFt(node.id)}
                  hideLabel={night || intent?.type === 'scale'}
                  compact={compact}
                  selected={node.id === selectedId}
                  editable={node.id === selectedId && !intent}
                  dim={mutedTie(node.id) || (!!movingId && (node.id === movingId || !!props.blocked?.has(node.id)))}
                  target={(!!movingId && node.id !== movingId && !props.blocked?.has(node.id)) || node.id === plugTarget}
                  onDown={(e, vertex) => startDrag(e, node.id, placement, vertex)}
                  onMove={moveDrag}
                  onUp={endDrag}
                />
              ) : placement.kind === 'point' ? (
                <Marker
                  key={node.id}
                  node={node}
                  at={toPx([placement.x, placement.y], view)}
                  r={markerR}
                  u={u}
                  night={night}
                  selected={node.id === selectedId}
                  target={(!!movingId && node.id !== movingId && !props.blocked?.has(node.id)) || node.id === plugTarget}
                  dim={mutedTie(node.id) || (!!movingId && (node.id === movingId || !!props.blocked?.has(node.id)))}
                  onDown={(e) => startDrag(e, node.id, placement)}
                  onMove={moveDrag}
                  onUp={endDrag}
                />
              ) : null,
            )}

            {selectedShape && !intent && <FlowArrows pts={selectedShape} u={u} />}
            {sockets.map(
              ({ runId, plug, joined }) =>
                plug &&
                !joined && (
                  <MalePlug
                    key={`plug-${runId}`}
                    at={plug[0]}
                    next={plug[1]}
                    u={cu}
                    big={runId === selectedId}
                    label={intent ? `Plug end of ${runId}` : `Plug end of ${runId}: drag it onto what it plugs into, or tap`}
                    menu={`node:${runId}`}
                    onDown={(e) => plugDown(e, runId)}
                    onMove={plugMove}
                    onUp={plugUp}
                  />
                ),
            )}
            {freeBadges.map((b) => (
              <ConnLabel key={`free-${b.id}`} at={[b.at[0], b.at[1] - 8 / k]} u={u} text={b.free > 0 ? `${b.free} free` : 'full'} open={b.free > 0} />
            ))}
            {itemPlugs.map((p) => (
              <MalePlug
                key={`item-plug-${p.id}`}
                at={p.at}
                next={p.center}
                u={cu * 0.85}
                loose={p.loose}
                label={`Plug of ${p.id}${p.loose ? ' (not plugged in)' : ''}: drag it onto what it plugs into, or tap`}
                menu={`node:${p.id}`}
                onDown={(e) => plugDown(e, p.id)}
                onMove={plugMove}
                onUp={plugUp}
              />
            ))}
            {sockets.map(({ runId, spots }) =>
              spots.map((sp) => {
                const moving = tapPreview && tapPreview.runId === runId && tapPreview.index === sp.index;
                const n = live.nodes[runId];
                const pl = n.placements?.[view.id];
                const at = moving && pl?.kind === 'path' ? pointAlong(shapePx(pl, view, n.smooth)!, tapPreview.along) : sp.at;
                const name = prettyPort(sp.port);
                const hot = intent?.type === 'connect' && intent.parentId === runId && intent.port === sp.port;
                return (
                  <Socket
                    key={`${runId}-${sp.port}`}
                    at={at}
                    u={cu}
                    open={!sp.childId}
                    joined={!!sp.childId && joinedRuns.has(sp.childId)}
                    big={runId === selectedId}
                    pulse={!sp.childId && (intent?.type === 'move' || intent?.type === 'connect' || (intent?.type === 'draw' && !draft.length))}
                    hot={hot || (snap?.parent === runId && snap.port === sp.port)}
                    label={sp.childId ? `${runId} ${name}: ${sp.childId} plugs in here` : `Open female ${name} on ${runId}`}
                    menu={sp.childId ? `node:${sp.childId}` : `socket:${runId}:${sp.port}:${sp.index ?? ''}`}
                    onDown={(e) => sockDown(e, runId, sp)}
                    onMove={sockMove}
                    onUp={sockUp}
                  />
                );
              }),
            )}

            {photoLinks.map((l) => (
              <PhotoLinkTag
                key={`pl-${l.kind}-${l.nodeId}-${l.otherId}`}
                link={l}
                u={cu}
                hot={l.nodeId === selectedId || l.otherId === selectedId}
                onTap={props.onShowOn && !intent ? () => props.onShowOn!(l.viewId, l.otherId) : undefined}
              />
            ))}

            {/* The selected item's zip ties, by its plug end (D81); the photo stays clean otherwise, and at night. */}
            {!intent &&
              (props.tieGuide || selectedId) &&
              tieMarks(live, view, { night, ties: true, only: props.tieGuide ? undefined : selectedId }, u)
                .filter((m) => !mutedTie(m.id) && (m.id === selectedId || view.width * k >= 750) && live.nodes[m.id]?.placements?.[view.id]?.kind === 'point')
                .map((m) => <TieMark key={`t-${m.id}`} ties={m.ties} at={m.at} u={u} />)}
            {selectedConn && (
              <g pointerEvents="none">
                {selectedConn.plug &&
                  (selectedConn.joined ? (
                    // Joined end to end: below the connector, clear of the run's own name tag.
                    <ConnLabel at={selectedConn.plug[0]} below u={u} text={`plug · in ${powerParent(live, selectedConn.runId)?.from ?? ''}`} />
                  ) : (
                    <ConnLabel at={selectedConn.plug[0]} away={selectedConn.plug[1]} u={u} text="plug" />
                  ))}
                {selectedConn.spots.map((sp) => (
                  <ConnLabel key={sp.port} at={sp.at} u={u} text={sp.childId ? `→ ${sp.childId}` : 'open'} open={!sp.childId} />
                ))}
              </g>
            )}
            {plugGhost &&
              (() => {
                const from = plugFrom(plugGhost.runId) ?? plugGhost.at;
                const t = plugGhost.target;
                // How far the plug is from it, once the photo has a scale (a cord is added past a few feet).
                const ft = t && hasScale(view) ? Math.round(gapFt(from, t.at, view)) : 0;
                return (
                  <g pointerEvents="none" className="plug-ghost">
                    <line x1={from[0]} y1={from[1]} x2={plugGhost.at[0]} y2={plugGhost.at[1]} stroke="#f59e0b" strokeWidth={2.5 * u} strokeDasharray={`${6 * u} ${4 * u}`} />
                    {t && (
                      <circle
                        cx={t.at[0]}
                        cy={t.at[1]}
                        r={(t.port ? 17 : 24) * u}
                        fill={t.full ? 'rgb(220 38 38 / 0.18)' : 'rgb(22 163 74 / 0.2)'}
                        stroke={t.full ? '#dc2626' : '#16a34a'}
                        strokeWidth={3 * u}
                      />
                    )}
                    <MalePlug at={plugGhost.at} next={from} u={u} big label="" />
                    <ConnLabel
                      at={t ? t.at : plugGhost.at}
                      u={u}
                      text={t ? (t.full ? `${t.name} is full` : `Plug into ${t.name}${ft >= 2 ? ` · ~${ft} ft away` : ''}`) : 'Drop on an outlet, splitter or open female'}
                      open={!!t && !t.full}
                    />
                  </g>
                );
              })()}
            {suggestions.map((sg, i) => {
              const mid: Pt = [(sg.a[0] + sg.b[0]) / 2, (sg.a[1] + sg.b[1]) / 2];
              return (
                <g key={`sg${i}`} className="suggest">
                  <g pointerEvents="none">
                    <line x1={sg.a[0]} y1={sg.a[1]} x2={sg.b[0]} y2={sg.b[1]} stroke="rgba(0,0,0,0.45)" strokeWidth={3.5 * u} strokeLinecap="round" />
                    <line
                      x1={sg.a[0]}
                      y1={sg.a[1]}
                      x2={sg.b[0]}
                      y2={sg.b[1]}
                      stroke="#fbbf24"
                      strokeWidth={2 * u}
                      strokeDasharray={`${7 * u} ${5 * u}`}
                      strokeLinecap="round"
                    />
                  </g>
                  <g
                    className="suggest-add"
                    transform={`translate(${mid[0]} ${mid[1]})`}
                    role="button"
                    aria-label={`Add suggested edge ${i + 1}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      addSuggestion(sg);
                    }}
                  >
                    <circle r={18 * u} fill="transparent" />
                    <circle r={10 * u} fill="#fbbf24" stroke="#78350f" strokeWidth={1.5 * u} />
                    <text y={4.6 * u} fontSize={15 * u} textAnchor="middle" fontWeight={800} fill="#451a03" pointerEvents="none">
                      +
                    </text>
                  </g>
                </g>
              );
            })}
            {drawing && draftNode && draftPlacement && <Lights {...lightsProps(draftNode, draftPlacement)} draft />}
            {drawing && drawPx.length > 0 && (
              <g className="draft">
                <polyline
                  points={[...drawPx, ...(drawing.area && drawPx.length > 2 ? [drawPx[0]] : [])].map((p) => p.join(',')).join(' ')}
                  fill="none"
                  strokeWidth={1.5 * u}
                  strokeDasharray={`${5 * u} ${4 * u}`}
                />
                {drawPx.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={(i === 0 ? 7 : 5.5) * u} strokeWidth={2 * u} />
                ))}
              </g>
            )}
            {intent?.type === 'scale' &&
              (view.measures ?? []).map((m, i) => {
                const a = toPx(m.a, view);
                const b = toPx(m.b, view);
                const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
                // "Sidewalk square (often)" is how the size was picked; on the photo, just the thing.
                const text = `${m.name ? `${m.name.replace(/\s*\(often\)/, '')} ` : ''}${+m.ft.toFixed(2)} ft`;
                // Kept inside the photo, like the runs' tags.
                const half = (text.length * 3.6 + 8) * u;
                const tx = Math.min(Math.max(mid[0], half), Math.max(half, view.width - half));
                return (
                  <g key={`m${i}`} className="draft scale saved">
                    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={2.5 * u} />
                    <g transform={`translate(${tx} ${Math.max(mid[1] - 14 * u, 12 * u)})`}>
                      <rect x={-(text.length * 3.6 + 6) * u} y={-9 * u} width={(text.length * 7.2 + 12) * u} height={16 * u} rx={4 * u} fill="rgba(255,255,255,0.92)" stroke="#38bdf8" strokeWidth={u} />
                      <text y={3.5 * u} fontSize={11 * u} textAnchor="middle" fill="#0f172a" fontWeight={700}>
                        {text}
                      </text>
                    </g>
                  </g>
                );
              })}
            {intent?.type === 'scale' && drawPx.length > 0 && (
              <g className="draft scale">
                <polyline points={drawPx.map((p) => p.join(',')).join(' ')} fill="none" strokeWidth={3 * u} />
                {drawPx.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={6 * u} />
                ))}
              </g>
            )}
          </svg>
        </div>
        {loupe && photoUrl && (
          <div className="loupe" style={{ left: loupe.x - 60, top: Math.max(4, loupe.y - 150) }} aria-hidden="true">
            <img
              src={photoUrl}
              alt=""
              draggable={false}
              style={{
                width: view.width * Math.min(4, k * 3),
                height: view.height * Math.min(4, k * 3),
                left: 60 - loupe.img[0] * Math.min(4, k * 3),
                top: 60 - loupe.img[1] * Math.min(4, k * 3),
              }}
            />
            <span className="loupe-cross" />
          </div>
        )}
        {night && props.onNightLevel && !intent && (
          <label className="night-level" title="How dark: dusk to night" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <span aria-hidden="true">🌆</span>
            <input
              ref={darkInput}
              key={Math.round((props.nightLevel ?? DEFAULT_NIGHT_LEVEL) * 100)}
              type="range"
              min={0}
              max={100}
              defaultValue={Math.round((props.nightLevel ?? DEFAULT_NIGHT_LEVEL) * 100)}
              aria-label="How dark: dusk to night"
              onInput={(e) => {
                // While sliding: only the sky and the glow's strength change (no redraw of the lights).
                const level = Number(e.currentTarget.value) / 100;
                const el = photoRoot.current;
                if (el) for (const [k, v] of Object.entries(nightVars(level))) el.style.setProperty(k, v);
                const sky = skyCanvas.current;
                const ctx = sky?.getContext('2d');
                if (sky && ctx) {
                  ctx.clearRect(0, 0, sky.width, sky.height);
                  paintNightSky(ctx, sky.width, sky.height, level);
                }
              }}
            />
            <span aria-hidden="true">🌙</span>
          </label>
        )}
        {/* One tip at a time (D104): "Measure to count bulbs" waits until the plug key folds away. */}
        {photoBulbs.runs > 0 && !night && (!intent || intent.type === 'draw') && (photoBulbs.bulbs > 0 || !(keyShown && legendOpen)) && (
          <div className="bulb-note" role="status" aria-label="Bulbs on this photo">
            💡{' '}
            {photoBulbs.bulbs > 0
              ? `${photoBulbs.approx ? '~' : ''}${photoBulbs.bulbs.toLocaleString()} bulbs${photoBulbs.counted < photoBulbs.runs ? ` · ${photoBulbs.runs - photoBulbs.counted} not measured` : ''}`
              : (
                <>
                  Measure<span className="wide-only"> the photo</span> to count bulbs
                </>
              )}
          </div>
        )}
        {keyShown && !legendOpen && (
          <button
            type="button"
            className="plug-legend-chip"
            aria-label="Show the plug key"
            title="What the plug and female shapes mean"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => setLegendOpen(true)}
          >
            Key
          </button>
        )}
        {keyShown && legendOpen && (
          <div className="plug-legend" role="note" aria-label="Plug key" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <span>
              <svg width="30" height="20" viewBox="-15 -10 30 20" aria-hidden="true">
                <MalePlug at={[-2, 0]} next={[-12, 0]} u={1} label="" />
              </svg>
              Plug<span className="wide-only"> (male)</span>
            </span>
            <span>
              <svg width="30" height="20" viewBox="-15 -10 30 20" aria-hidden="true">
                <Socket at={[0, 0]} u={1} open hot={false} label="" />
              </svg>
              Open<span className="wide-only"> female</span>
            </span>
            <span>
              <svg width="30" height="20" viewBox="-15 -10 30 20" aria-hidden="true">
                <Socket at={[0, 0]} u={1} open={false} hot={false} label="" />
              </svg>
              In use
            </span>
            <span className="muted wide-only">Drag a plug onto what it plugs into{itemPlugs.some((p) => p.loose) ? '; amber = not plugged in yet' : ''}</span>
            <button
              type="button"
              className="link"
              aria-label="Hide the plug key"
              onClick={() => {
                setLegendOpen(false);
                try {
                  localStorage.setItem(LEGEND_KEY, '0');
                } catch {
                  // private mode: this visit only
                }
              }}
            >
              ✕
            </button>
          </div>
        )}
        <div className="photo-tools" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <button type="button" onClick={props.onUndo} disabled={!props.canUndo} aria-label="Undo" title="Undo">
            ↶
          </button>
          <button type="button" onClick={props.onRedo} disabled={!props.canRedo} aria-label="Redo" title="Redo">
            ↷
          </button>
          <button type="button" className="photo-fit" onClick={fit} aria-label="Fit photo">
            Fit
          </button>
        </div>
      </div>

      {intent && (
        <div className={`photo-banner${drawing ? ' drawing' : ''}`} role="status">
          {intent.type === 'place' && (
            <>
              <span>
                Tap the photo where <b>{intent.name}</b> goes.
                {intent.target?.parent && (
                  <>
                    {' '}
                    It plugs into <b>{intent.target.parent}</b>
                    {display.nodes[intent.target.parent]?.placements?.[view.id] ? '.' : ' (not on this photo yet, so no cable is drawn).'}
                  </>
                )}
              </span>
              {intent.presetId && props.onSkipPlacing && (
                <button type="button" onClick={() => props.onSkipPlacing!(intent)}>
                  Add without placing
                </button>
              )}
            </>
          )}
          {drawing && (
            <>
              <span>
                {fanMode
                  ? 'Tap the top of the tree, then the left and right of its base, for '
                  : shapeMode !== 'free'
                    ? `${SHAPE_HINT[shapeMode]} for `
                    : drawing.area
                      ? 'Tap around the bush to outline '
                      : 'Tap along the house to draw '}
                <b>{drawing.name}</b>
                {drawing.target?.parent ? (
                  <>
                    {' '}
                    (plugs into <b>{drawing.target.parent}</b>)
                  </>
                ) : null}
                . {corners ? `${corners} point${corners === 1 ? '' : 's'}.` : drawing.area ? 'Start where it plugs in.' : 'Start at the plug end, or on an open female to plug in there.'}
                {suggestions.length > 0 && <span className="muted"> Or tap + on a dashed edge to add all of it.</span>}
                {snap && (
                  <>
                    {' '}
                    <b className="snap-note">
                      ✓ Plugs into {snap.parent} {prettyPort(snap.port)}
                    </b>
                  </>
                )}
              </span>
              <button
                type="button"
                disabled={!draft.length}
                onClick={() => {
                  if (fanMode || shapeMode !== 'free') return applyShapeTaps(shapeTaps.slice(0, -1));
                  // A traced stretch goes back in one step.
                  const n = segs[segs.length - 1]?.n ?? 1;
                  if (segs.length <= 1) setSnap(undefined);
                  setDraft((d) => d.slice(0, Math.max(0, d.length - n)));
                  setSegs((sg) => sg.slice(0, -1));
                }}
              >
                Undo point
              </button>
              {!drawing.area && (!draftBase || drawnAsLights(draftBase)) && (
                <span className="seg shape-seg" role="group" aria-label="Shape">
                  {SHAPES.map(([k, name]) => (
                    <button
                      key={k}
                      type="button"
                      className={shapeMode === k ? 'on' : ''}
                      aria-pressed={shapeMode === k}
                      onClick={() => {
                        setShapeMode(k);
                        setShapeTaps([]);
                        setDraft([]);
                        setSegs([]);
                        setSnap(undefined);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </span>
              )}
              <button
                type="button"
                className="primary"
                disabled={fanMode ? shapeTaps.length < 3 : shapeMode !== 'free' ? shapeTaps.length < SHAPE_TAPS[shapeMode] : draft.length < (drawing.area ? 3 : 2)}
                onClick={() => props.onFinishRun(drawing, draft, opts, snap, !fanMode && shapeMode === 'wrap')}
              >
                Done
              </button>
              <button type="button" onClick={props.onCancelIntent}>
                Cancel
              </button>
              {/* Optional helpers, off unless turned on (tapping it yourself is the most precise). */}
              <span className="helpers" role="group" aria-label="Drawing helpers">
                <button
                  type="button"
                  aria-pressed={follow}
                  aria-label={`Follow edges${follow && photoUrl && !edges ? ' (reading photo…)' : ''}`}
                  className={follow ? 'on' : ''}
                  title="Follow edges: snap taps to edges in the photo and follow the roof line between them"
                  onClick={() => {
                    setFollow(!follow);
                    remember(FOLLOW_KEY, !follow);
                  }}
                >
                  🧲{follow && photoUrl && !edges ? '…' : ''}
                </button>
                {freeRun && (
                  <button
                    type="button"
                    aria-pressed={suggest}
                    aria-label={`Suggest edges${suggest && !follow && photoUrl && !edges ? ' (reading photo…)' : ''}`}
                    className={suggest ? 'on' : ''}
                    title="Suggest edges: show the roof's long straight edges as dashed lines; tap + on one to add the whole edge"
                    onClick={() => {
                      setSuggest(!suggest);
                      remember(SUGGEST_KEY, !suggest);
                    }}
                  >
                    ✨{suggest && !follow && photoUrl && !edges ? '…' : ''}
                  </button>
                )}
              </span>
              {opts && draftNode && runStyle(draftNode) !== 'plain' && (
                <>
                  <button type="button" className="style-toggle" aria-expanded={showStyle} onClick={() => setShowStyle((v) => !v)}>
                    🎨 Style {showStyle ? '▴' : '▾'}
                  </button>
                  {showStyle && <LightOptions value={opts} area={drawing.area} onChange={(patch) => setOpts((o) => (o ? { ...o, ...patch } : o))} />}
                </>
              )}
            </>
          )}
          {intent.type === 'scale' && (
            <>
              <b className="banner-title">📏 Measure</b>
              {!!view.measures?.length && (
                <span className="measure-list" aria-label="Measurements">
                  Scale from{' '}
                  {view.measures.map((m, i) => (
                    <span key={i} className="chip measure-chip">
                      {m.name ? `${m.name.replace(/\s*\(often\)/, '')} ` : ''}
                      {+m.ft.toFixed(2)} ft{m.on === 'yard' ? ' · yard' : ''}
                      <button type="button" aria-label={`Remove measurement ${i + 1}`} onClick={() => props.onRemoveMeasure(i)}>
                        ✕
                      </button>
                    </span>
                  ))}
                  {spread !== undefined &&
                    (spread <= 0.06 ? (
                      <b className="snap-note"> ✓ They agree within {Math.max(1, Math.round(spread * 100))}%.</b>
                    ) : (
                      <b className="warn-note">
                        {' '}
                        ⚠ They differ by {Math.round(spread * 100)}%: things nearer or farther than your lights scale differently.
                      </b>
                    ))}
                  {view.yard &&
                    (view.yard.k !== undefined ? (
                      <b className="snap-note"> ✓ The yard scale follows the depth.</b>
                    ) : (
                      <span className="muted"> Yard: measure one more thing on the ground, nearer or farther, so the yard scale follows the depth.</span>
                    ))}
                </span>
              )}
              {scalePx ? (
                <form
                  className="scale-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (scaleFeet > 0) props.onAddMeasure({ a: draft[0], b: draft[1], ft: scaleFeet, name: refName, ...(measureOn === 'yard' ? { on: 'yard' as const } : {}) });
                  }}
                >
                  <label>
                    That line is{' '}
                    <input
                      autoFocus
                      inputMode="decimal"
                      aria-label="Length in feet"
                      value={feet}
                      onChange={(e) => {
                        setFeet(e.target.value);
                        setRefName(undefined);
                      }}
                      size={4}
                    />{' '}
                    ft
                  </label>
                  <button type="submit" className="primary" disabled={!(scaleFeet > 0)}>
                    Save
                  </button>
                  <span className="seg measure-on" role="group" aria-label="Where it is">
                    {(
                      [
                        ['house', 'On the house'],
                        ['yard', 'In the yard'],
                      ] as const
                    ).map(([k, name]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={measureOn === k}
                        className={measureOn === k ? 'on' : ''}
                        onClick={() => {
                          setMeasureOn(k);
                          setRefName(undefined);
                        }}
                      >
                        {name}
                      </button>
                    ))}
                  </span>
                  <span className="measure-refs" role="group" aria-label="Common sizes">
                    {(measureOn === 'yard' ? YARD_REFS : MEASURE_REFS).map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        className="chip"
                        onClick={() => {
                          setFeet(String(r.ft));
                          setRefName(r.name);
                        }}
                      >
                        {r.name} {r.size}
                      </button>
                    ))}
                  </span>
                  {!!props.knownLengths?.length && (
                    <span className="measure-refs" role="group" aria-label="Measured lengths">
                      <span className="measure-refs-title">Your measured lengths: draw your line along the same edge</span>
                      {props.knownLengths.map((k) => (
                        <button
                          key={`${k.name}-${k.ft}`}
                          type="button"
                          className="chip"
                          title={k.note}
                          onClick={() => {
                            setFeet(String(k.ft));
                            setRefName(`${k.name} (${k.via ?? 'from above'})`);
                          }}
                        >
                          {k.name} {k.ft} ft
                        </button>
                      ))}
                    </span>
                  )}
                </form>
              ) : (
                <>
                <span>
                  {view.measures?.length
                    ? 'Add another to check the scale: tap both ends of something else you know.'
                    : 'Tap both ends of something you know the size of, like a double garage door (16 ft) or the front door (3 ft wide).'}{' '}
                  <details className="measure-tips">
                    <summary>Tips</summary>A front door is almost always 3 ft wide and 6 ft 8 in tall; a single garage door 8 or 9 ft.
                    Windows vary (often 3 ft, but 2 to 4 ft). Most accurate: something long, on the same wall as your lights, in a
                    photo taken straight on from across the street. Two measurements that agree mean you can trust the lengths.
                    For stakes, bushes and cords across the lawn, also measure two things lying in the yard at different
                    distances (a sidewalk square near you, the front walk by the door) and pick “In the yard”: things nearer
                    the camera look bigger, and the yard scale follows that.
                  </details>
                  {props.maps ? (
                    <>
                      {' '}
                      <button
                        type="button"
                        className="from-above"
                        aria-expanded={gmaps}
                        onClick={() => setGmaps((v) => !v)}
                        title="Measure a long roof edge in Google Maps and type it in, for a steadier scale"
                      >
                        🗺 Google Maps {gmaps ? '▴' : '▾'}
                      </button>
                    </>
                  ) : (
                    props.onMeasureFromAbove && (
                      <>
                        {' '}
                        <button type="button" className="from-above" onClick={props.onMeasureFromAbove} title="Measure long roof edges on an aerial photo, for a steadier scale">
                          🛰 Measure from above
                        </button>
                      </>
                    )
                  )}
                </span>
                {props.maps && gmaps && (
                  <GoogleLengths
                    lengths={props.maps.lengths}
                    mapsUrl={props.maps.url}
                    onAdd={props.maps.onAdd}
                    onRemove={props.maps.onRemove}
                    onMeasureFromAbove={props.onMeasureFromAbove}
                  />
                )}
                </>
              )}
            </>
          )}
          {intent.type === 'move' && (
            <span>
              Tap what <b>{intent.nodeId}</b> plugs into<span className="wide-only">{intent.fresh ? ' to run its cord' : ''}. On a run, tap near the female it uses.</span>
            </span>
          )}
          {intent.type === 'connect' && (
            <>
              <span>
                Tap the strand or item that plugs into{' '}
                <b>
                  {intent.parentId} {prettyPort(intent.port)}
                </b>
                .
              </span>
              <button type="button" className="primary" onClick={() => props.onConnectNew(intent)}>
                + New item
              </button>
              {intent.port.startsWith('tap') && (
                <button type="button" onClick={() => props.onRemoveFemale(intent.parentId, Number(intent.port.slice(3)) - 1)}>
                  Remove this female
                </button>
              )}
            </>
          )}
          {intent.type === 'splice' && (
            <>
              <span>
                Tap along <b>{intent.nodeId}</b> where an inline female goes{intent.added ? ` (${intent.added} added)` : ''}. Drag a female to
                slide it.
              </span>
              <button type="button" className="primary" onClick={props.onCancelIntent}>
                Done
              </button>
            </>
          )}
          {install && (
            <>
              <span>
                Install: tap each item as you put it up.{' '}
                <b>
                  {install.done} of {install.steps.length}
                </b>{' '}
                done on this photo.
                {install.next ? (
                  <>
                    {' '}
                    Next: <b>{install.next.n}.</b> {install.next.text}
                  </>
                ) : (
                  ' All done. 🎉'
                )}
              </span>
              {install.next && (
                <button type="button" className="primary" onClick={() => props.onToggleInstalled(install.next!.id)}>
                  ✓ {install.next.name || install.next.id} is up
                </button>
              )}
              {/* Leaves install mode ("Done" beside "… is up" read like ticking it off). */}
              <button type="button" onClick={props.onCancelIntent}>
                Exit
              </button>
            </>
          )}
          {intent.type === 'part' && (
            <>
              <span>
                <b>{intent.nodeId}</b> is drawn on <b>{intent.otherName}</b> too. Is this more of the same strand, going on round the house?
              </span>
              <button type="button" className="primary" onClick={() => props.onJoinParts?.(intent.nodeId, true)}>
                🔗 More of {intent.nodeId}: add the lengths
              </button>
              <button type="button" onClick={() => props.onJoinParts?.(intent.nodeId, false)}>
                Same lights again
              </button>
            </>
          )}
          {!drawing && intent.type !== 'splice' && intent.type !== 'install' && intent.type !== 'part' && (
            <button type="button" onClick={props.onCancelIntent}>
              {/* Measurements are saved as they are made: leaving says Done, not Cancel (D106). */}
              {intent.type === 'move' && intent.fresh ? 'Later' : intent.type === 'scale' && view.measures?.length ? 'Done' : 'Cancel'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Glass shapes (unit size, socket at the origin, pointing up) and per-colour glow. */
export function BulbDefs({ colors }: { colors: string[] }) {
  return (
    <defs>
      <g id="bulb-c9">
        <path d="M-0.3,-0.3 C-0.7,-0.78 -0.55,-1.6 0,-2.3 C0.55,-1.6 0.7,-0.78 0.3,-0.3 Z" stroke="rgba(0,0,0,0.4)" strokeWidth={0.07} />
        <path d="M-0.2,-0.62 C-0.38,-0.95 -0.3,-1.4 -0.08,-1.8" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={0.1} strokeLinecap="round" />
        <line x1={0} y1={-0.42} x2={0} y2={0.12} strokeWidth={0.62} />
      </g>
      <g id="bulb-c9-lit">
        <path d="M-0.3,-0.3 C-0.7,-0.78 -0.55,-1.6 0,-2.3 C0.55,-1.6 0.7,-0.78 0.3,-0.3 Z" stroke="none" />
        <line x1={0} y1={-0.42} x2={0} y2={0.12} strokeWidth={0.62} />
      </g>
      <g id="bulb-mini">
        <path d="M0,-0.3 C-0.42,-0.55 -0.4,-1.45 0,-1.9 C0.4,-1.45 0.42,-0.55 0,-0.3 Z" stroke="rgba(0,0,0,0.4)" strokeWidth={0.08} />
        <line x1={0} y1={-0.42} x2={0} y2={0.1} strokeWidth={0.44} />
      </g>
      <g id="bulb-mini-lit">
        <path d="M0,-0.3 C-0.42,-0.55 -0.4,-1.45 0,-1.9 C0.4,-1.45 0.42,-0.55 0,-0.3 Z" stroke="none" />
        <line x1={0} y1={-0.42} x2={0} y2={0.1} strokeWidth={0.44} />
      </g>
      {colors.map((c, i) => (
        <g key={c}>
          <radialGradient id={`bc${i}-lit`} cx="50%" cy="62%" r="62%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.45" stopColor={c} stopOpacity={0.95} />
            <stop offset="1" stopColor={c} />
          </radialGradient>
          <radialGradient id={`bc${i}-halo`}>
            <stop offset="0" stopColor={c} stopOpacity={0.7} />
            <stop offset="0.4" stopColor={c} stopOpacity={0.22} />
            <stop offset="1" stopColor={c} stopOpacity={0} />
          </radialGradient>
        </g>
      ))}
    </defs>
  );
}

interface MarkerProps {
  node: DisplayNode;
  at: Pt;
  r: number;
  u: number;
  /** Night preview: an item that lights up (an inflatable, a lit prop) glows; no badge or ID. */
  night?: boolean;
  selected: boolean;
  target: boolean;
  dim: boolean;
  onDown: (e: RPointerEvent) => void;
  onMove: (e: RPointerEvent) => void;
  onUp: (e: RPointerEvent) => void;
}

/** A tag on the photo: the name (shortened) and the code when selected, else just the code (D91). */
export function tagName(node: Pick<DisplayNode, 'id' | 'label'>): string {
  const name = node.label.trim();
  if (!name) return node.id;
  return `${name.length > 26 ? `${name.slice(0, 25).trimEnd()}…` : name} · ${node.id}`;
}

export function Marker({ node, at, r, u, night, selected, target, dim, onDown, onMove, onUp }: MarkerProps) {
  const c = TONE_COLORS[toneOf(node)];
  const tag = selected ? tagName(node) : node.id;
  const labelW = (tag.length * 8 + 12) * u;
  if (night) {
    // Lit things (inflatables, props, lights) stay clear; power gear (outlets, cords, splitters) fades away.
    const lit = node.kind === 'load';
    return (
      <g
        className={`marker night${selected ? ' selected' : ''}`}
        data-menu={`node:${node.id}`}
        transform={`translate(${at[0]} ${at[1]})`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        role="button"
        aria-label={`${node.id} ${node.label} on photo`}
      >
        <circle r={r * 1.5} fill="transparent" />
        {selected && <circle r={r} fill="none" stroke="#f59e0b" strokeWidth={3 * u} />}
        <text y={6 * u} fontSize={18 * u} textAnchor="middle" opacity={lit ? 1 : 0.35}>
          {iconFor(node)}
        </text>
      </g>
    );
  }
  return (
    <g
      className={`marker${selected ? ' selected' : ''}${target ? ' target' : ''}${dim ? ' dim' : ''}`}
      data-menu={`node:${node.id}`}
      transform={`translate(${at[0]} ${at[1]})`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      role="button"
      aria-label={`${node.id} ${node.label} on photo`}
    >
      <circle r={r * 1.5} fill="transparent" />
      <circle r={r} fill="#ffffff" stroke={selected ? '#f59e0b' : c.stroke} strokeWidth={(selected ? 4 : 2.5) * u} />
      <text y={6 * u} fontSize={18 * u} textAnchor="middle">
        {iconFor(node)}
      </text>
      <rect x={-labelW / 2} y={r + 3 * u} width={labelW} height={17 * u} rx={5 * u} fill={c.fill} stroke={c.stroke} strokeWidth={u} />
      <text y={r + 15.5 * u} fontSize={12 * u} textAnchor="middle" fontWeight={700} fill={c.text} fontFamily="ui-monospace, Menlo, monospace">
        {tag}
      </text>
      {node.status !== 'planned' && <DoneBadge at={[r * 0.8, -r * 0.8]} u={u} />}
      {node.fix && <FixBadge at={[-r * 0.8, -r * 0.8]} u={u} />}
    </g>
  );
}

interface LightsProps {
  node: LightNode;
  placement: Placement;
  view: PhotoView;
  guideColor?: string;
  /** Zip ties to show beside the tag (the selected run's). */
  ties?: Ties;
  /** One screen pixel in photo pixels (exact, for outlines and labels). */
  u: number;
  /** The same, in zoom steps (for bulb sizes and how many to draw). */
  ub: number;
  night: boolean;
  grad: (color: string) => string;
  selected?: boolean;
  /** Show draggable corner handles (selected, and not placing or drawing). */
  editable?: boolean;
  dim?: boolean;
  /** Can be tapped as what the moving item plugs into. */
  target?: boolean;
  /** The live preview while drawing: not interactive. */
  draft?: boolean;
  /** No ID and length label (saved pictures). */
  hideLabel?: boolean;
  /** A small photo: the tag says just the ID (unless selected). */
  compact?: boolean;
  /** One part of a run drawn in parts: the feet of all its parts (undefined until each photo has a scale). */
  whole?: { ft?: number };
  onDown?: (e: RPointerEvent, vertex?: number) => void;
  onMove?: (e: RPointerEvent) => void;
  onUp?: (e: RPointerEvent) => void;
}

const DROPS = [6, 10, 14, 8, 12, 7, 11];

/**
 * Where a drawn run's handles go (photo pixels): its points, or a wrap's bottom and top (D88),
 * just past the ends of the post so its plug and female are not in the way.
 */
function handlesOf(placement: Exclude<Placement, { kind: 'point' }>, view: Pick<PhotoView, 'width' | 'height'>, u: number): Pt[] {
  const px = placement.points.map((p) => toPx(p, view));
  const post = placement.kind === 'path' && placement.wrap ? wrapAxis(px) : undefined;
  if (!post) return px;
  const { bottom: b, top: t } = post;
  const len = Math.hypot(t[0] - b[0], t[1] - b[1]) || 1;
  const off = (22 * u) / len;
  return [
    [b[0] - (t[0] - b[0]) * off, b[1] - (t[1] - b[1]) * off],
    [t[0] + (t[0] - b[0]) * off, t[1] + (t[1] - b[1]) * off],
  ];
}

/**
 * A light run or a lit bush, drawn like the real thing: C9/C7 glass bulbs in sockets on the
 * wire, minis, ground stakes, icicle drops, a net or a wrapped bush; glowing at night.
 * Real sizes and spacing once the photo has a scale, but never too small to see.
 */
export function Lights(props: LightsProps) {
  const { node, placement, view, u, ub, night, grad, selected, editable, dim, target, draft, hideLabel, compact, onDown, onMove, onUp } = props;
  const area = placement.kind === 'area';
  const style = runStyle(node);
  // A mega tree keeps its three points (top, base left, base right); other bushes are rounded.
  const fan = area && areaStyle(node) === 'fan';
  const shape = useMemo(
    () => (fan && placement.kind === 'area' ? placement.points.map((q) => toPx(q, view)) : (shapePx(placement, view, node.smooth) ?? [])),
    [placement, view.width, view.height, node.smooth, fan],
  );
  const colors = bulbColors(node);
  const wire = wireColorOf(node);
  const pale = wire === wireColorOf({ color: 'white' });
  // House or yard scale; in the yard, sized where it stands (a bush's base, a run's middle).
  const on = scaleOnFor(view, node as Pick<DisplayNode, 'scaleOn'>, placement);
  const yRef = shape.length ? (area ? Math.max(...shape.map((p) => p[1])) : shape.reduce((a, p) => a + p[1], 0) / shape.length) : view.height / 2;
  const spacing = bulbSpacingPx(node, view, yRef, on);
  const inch = footPx(view, yRef, on) / 12;
  const shapeKind = style === 'c9' || style === 'pathway' ? 'c9' : style === 'pixel' ? 'pixel' : 'mini';
  const w = shapeKind === 'c9' ? Math.max(1.4 * inch, 5.5 * ub) : shapeKind === 'pixel' ? Math.max(0.6 * inch, 3.4 * ub) : Math.max(0.4 * inch, 2.8 * ub);
  // Zoomed out, real spacing can be a pixel or two: draw every Nth bulb so each one still
  // reads as a light (zoom in to see them all).
  const stride = Math.max(1, Math.ceil((shapeKind === 'c9' ? w * 1.5 : w * 1.9) / spacing));
  const step = spacing * stride;
  const net = area && areaStyle(node) === 'net';
  const strands = useMemo(() => (fan && shape.length >= 3 ? megaTreeStrands(shape[0], shape[1], shape[2], MEGA_TREE_STRANDS) : []), [fan, shape]);
  const bulbs = useMemo(
    () =>
      fan
        ? strands.flatMap(([a, z]) => pointsAlong([a, z], step).slice(1))
        : style === 'plain' && !area
          ? []
          : area
            ? areaBulbs(shape, step, net ? 'net' : 'wrap')
            : pointsAlong(shape, step),
    [shape, step, style, area, net, fan, strands],
  );
  const line = shape.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const b = useMemo(() => bounds(shape), [shape]);
  const cord = node.kind === 'cord';
  const wireW = cord ? Math.max(0.35 * inch, 3.2 * ub) : Math.max(0.28 * inch, 1.3 * ub);
  const sym = shapeKind === 'c9' ? 'bulb-c9' : 'bulb-mini';
  const lit = night ? '-lit' : '';
  const fid = `${node.id}${draft ? '-draft' : ''}`;

  // Label: ID, and the length and bulb count (or bush size) once there is a scale.
  let info = '';
  if (hasScale(view) && shape.length > 1) {
    if (area) {
      const s = areaSizeFt(placement, view, on);
      if (s) info = ` · ~${Math.round(s.w)}×${Math.round(s.h)} ft`;
    } else {
      // A wrap counts the lights round the post, not the spiral drawn (D85, D88).
      const ft = (placement.kind === 'path' && placement.wrap ? wrapLengthFt(placement.points.map((q) => toPx(q, view)), view, on) : undefined) ?? lengthFtAlong(shape, view, on) ?? 0;
      // One part of a strand drawn in parts: this part's feet of the whole (D89).
      const of = props.whole ? ` of ${props.whole.ft !== undefined ? `~${Math.round(props.whole.ft)}` : '?'}` : '';
      // A run put up more than once (Qty): this run's feet and bulbs "each", as on the plan card;
      // the photo's bulb total counts every copy.
      const copies = (node as DisplayNode).qty ?? 1;
      const each = copies > 1 ? ' each' : '';
      info = `${copies > 1 ? ` · x${copies}` : ''} · ~${Math.round(ft)}${of} ft${style !== 'plain' ? ` · ${bulbCount(ft, spacingInOf(node))} bulbs${each}` : ''}`;
    }
  }
  // Names first once selected (D91): "C9 roofline run · L01 · ~25 ft"; just the code otherwise.
  const label = `${draft ? 'New' : selected ? tagName(node) : node.id}${compact && !selected && !draft ? '' : info}`;
  const labelW = (label.length * 7.4 + 12) * u;
  const lift = shapeKind === 'c9' && !area ? 2.4 * w + (style === 'pathway' ? Math.max(6 * inch, 2.2 * w) : 0) : 0;
  // Over the run's start, but kept inside the photo: a run that starts at its edge kept only half
  // of its tag ("ine C9 warm white, f…").
  const [sx, sy] = shape[0] ?? [0, 0];
  const edge = labelW / 2 + 2 * u;
  const tieW = props.ties ? ((Math.min(props.ties.count, 4) * 2.6 + 0.6) * 5 + tiesText(props.ties).length * 7.2 + 22) * u : 0;
  const lx = Math.min(Math.max(sx, edge), Math.max(edge, view.width - edge - tieW));
  const ly = Math.max(sy, 32 * u + lift);

  const bulb = (p: Pt, i: number, rot = 0) => {
    const c = colors[i % colors.length];
    const fill = night ? `url(#${grad(c)}-lit)` : c;
    if (shapeKind === 'pixel') return <circle key={i} cx={p[0]} cy={p[1]} r={w / 2} fill={fill} stroke={night ? 'none' : 'rgba(0,0,0,0.45)'} strokeWidth={0.6 * ub} />;
    return <use key={i} href={`#${sym}${lit}`} transform={`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})${rot ? ` rotate(${rot})` : ''} scale(${w.toFixed(2)})`} fill={fill} stroke={wire} />;
  };
  const halo = (p: Pt, i: number, up: number) => {
    const c = colors[i % colors.length];
    return <circle key={`h${i}`} cx={p[0]} cy={p[1] - up} r={w * (shapeKind === 'c9' ? 3.2 : 3.6)} fill={`url(#${grad(c)}-halo)`} className="glow" />;
  };

  // Per-style pieces.
  let body: React.ReactNode = null;
  if (area) {
    const rot = (i: number) => ((i * 53) % 7) * 15 - 45;
    body = (
      <>
        {fan ? (
          strands.map(([a, z], i) => <line key={`st${i}`} x1={a[0]} y1={a[1]} x2={z[0]} y2={z[1]} stroke={wire} strokeWidth={wireW * 0.8} opacity={0.85} />)
        ) : net ? (
          <NetMesh id={fid} ring={shape} step={step} box={b} wire={wire} width={wireW * 0.8} />
        ) : (
          <polyline points={bulbs.map((p) => p.join(',')).join(' ')} fill="none" stroke={wire} strokeWidth={wireW * 0.8} opacity={0.8} />
        )}
        {night && <g>{bulbs.map((p, i) => halo(p, i, w * 0.9))}</g>}
        {bulbs.map((p, i) => bulb(p, i, shapeKind === 'mini' ? rot(i) : 0))}
      </>
    );
  } else if (style === 'pathway') {
    const stakeH = Math.max(6 * inch, 2.2 * w);
    body = (
      <>
        {bulbs.map((p, i) => (
          <line key={`s${i}`} x1={p[0]} y1={p[1]} x2={p[0]} y2={p[1] - stakeH} stroke={wire} strokeWidth={Math.max(0.35 * inch, 1.2 * ub)} strokeLinecap="round" />
        ))}
        {night && <g>{bulbs.map((p, i) => halo([p[0], p[1] - stakeH], i, w * 1.2))}</g>}
        {bulbs.map((p, i) => bulb([p[0], p[1] - stakeH], i))}
      </>
    );
  } else if (style === 'icicle') {
    const unit = Math.max(inch, w / 2.2);
    const drops = bulbs.map((p, i) => {
      const len = DROPS[i % DROPS.length] * unit;
      const n = Math.max(1, Math.round(len / Math.max(3 * inch, 2.2 * w)));
      return { p, len, on: Array.from({ length: n }, (_, k) => [p[0], p[1] + (len * (k + 1)) / n] as Pt) };
    });
    body = (
      <>
        {drops.map((d, i) => (
          <line key={`d${i}`} x1={d.p[0]} y1={d.p[1]} x2={d.p[0]} y2={d.p[1] + d.len} stroke={wire} strokeWidth={wireW * 0.7} />
        ))}
        {night && <g>{drops.flatMap((d, i) => d.on.map((q, j) => halo(q, i * 7 + j, -w * 0.9)))}</g>}
        {drops.flatMap((d, i) => d.on.map((q, j) => bulb(q, i * 7 + j, 180)))}
      </>
    );
  } else if (style !== 'plain') {
    const rot = (i: number) => (shapeKind === 'mini' ? (((i * 37) % 3) - 1) * 24 : 0);
    body = (
      <>
        {night && <g>{bulbs.map((p, i) => halo(p, i, shapeKind === 'c9' ? w * 1.2 : shapeKind === 'pixel' ? 0 : w * 0.9))}</g>}
        {bulbs.map((p, i) => bulb(p, i, rot(i)))}
      </>
    );
  }

  const ringD = area && shape.length ? `M${line.replace(/ /g, ' L')} Z` : '';


  return (
    <g
      className={`run${area ? ' bush' : ''}${selected ? ' selected' : ''}${dim ? ' dim' : ''}${target ? ' target' : ''}${draft ? ' draft-run' : ''}`}
      data-menu={draft ? undefined : `node:${node.id}`}
      onPointerMove={onMove}
      onPointerUp={onUp}
      pointerEvents={draft ? 'none' : undefined}
      aria-hidden={draft || undefined}
      aria-label={draft ? undefined : area ? `${node.id} ${node.label} on a bush` : cord ? `${node.id} ${node.label} run` : `${node.id} ${node.label} light run`}
      role={draft ? undefined : 'button'}
    >
      {!draft &&
        (area ? (
          <path d={ringD} fill="transparent" stroke="transparent" strokeWidth={14 * u} onPointerDown={(e) => onDown?.(e)} />
        ) : (
          <polyline points={line} fill="none" stroke="transparent" strokeWidth={22 * u} onPointerDown={(e) => onDown?.(e)} />
        ))}
      <g pointerEvents="none" opacity={draft ? 0.85 : undefined}>
        {(selected || target) && (area ? <path d={ringD} fill="none" stroke={selected ? '#f59e0b' : '#2563eb'} strokeWidth={3 * u} strokeDasharray={target && !selected ? `${6 * u} ${4 * u}` : undefined} /> : <polyline points={line} fill="none" stroke={selected ? '#f59e0b' : '#2563eb'} strokeWidth={(wireW / u + 5) * u} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} strokeDasharray={target && !selected ? `${6 * u} ${4 * u}` : undefined} />)}
        {area ? (
          <path d={ringD} fill="none" stroke={wire} strokeWidth={wireW * 0.8} opacity={net ? 0.9 : 0.35} />
        ) : (
          <>
            {/* A cord (zip cord, extension cord) has a light edge round a dark one, so green on grass,
                black on shingles and any cord at dusk still shows (D88). */}
            {cord && <polyline points={line} fill="none" stroke={night ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.85)'} strokeWidth={wireW + 4.4 * u} strokeLinecap="round" strokeLinejoin="round" />}
            {/* White wire (white zip cord, white-wire strings) keeps a thin dark edge, so it shows on pale trim. */}
            {(pale || cord) && <polyline points={line} fill="none" stroke="rgba(15,23,42,0.75)" strokeWidth={wireW + 1.8 * u} strokeLinecap="round" strokeLinejoin="round" />}
            <polyline points={line} fill="none" stroke={wire} strokeWidth={wireW} strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {style === 'plain' && !area && !cord && <polyline points={line} fill="none" stroke={colors[0]} strokeWidth={5 * u} strokeDasharray={`${2 * u} ${6 * u}`} strokeLinecap="round" />}
        {props.guideColor && !night && !draft && (
          <g data-tie-guide={node.id} strokeLinejoin="round" strokeLinecap="round" fill="none">
            <polyline points={area ? line + ' ' + line.split(' ')[0] : line} stroke="#0f172a" strokeWidth={8 * u} />
            <polyline points={area ? line + ' ' + line.split(' ')[0] : line} stroke="#fff" strokeWidth={6.5 * u} />
            <polyline points={area ? line + ' ' + line.split(' ')[0] : line} stroke={props.guideColor} strokeWidth={4.5 * u} />
          </g>
        )}
        {body}
        <g transform={`translate(${lx} ${ly - 18 * u - lift})`} display={hideLabel ? 'none' : undefined}>
          <rect x={-labelW / 2} y={-12 * u} width={labelW} height={18 * u} rx={5 * u} fill="rgba(255,255,255,0.92)" stroke="#475569" strokeWidth={u} />
          <text y={1.5 * u} fontSize={12 * u} textAnchor="middle" fontWeight={700} fill="#0f172a" fontFamily="ui-monospace, Menlo, monospace">
            {label}
          </text>
          {!draft && (node as DisplayNode).status !== undefined && (node as DisplayNode).status !== 'planned' && <DoneBadge at={[labelW / 2 + 2 * u, -3 * u]} u={u} />}
          {!draft && (node as DisplayNode).fix && <FixBadge at={[-labelW / 2 - 2 * u, -3 * u]} u={u} />}
          {props.ties && <TieMark ties={props.ties} at={[labelW / 2 + 16 * u, -3 * u]} u={u} />}
        </g>
      </g>
      {editable &&
        placement.kind !== 'point' &&
        handlesOf(placement, view, u).map(([x, y], i) => {
          return (
            <circle
              key={`v${i}`}
              className="vertex"
              cx={x}
              cy={y}
              r={9 * u}
              strokeWidth={2.5 * u}
              onPointerDown={(e) => onDown?.(e, i)}
              aria-label={placement.kind === 'path' && placement.wrap && wrapAxis(placement.points.map((q) => toPx(q, view))) ? `${i ? 'Top' : 'Bottom'} of the post for ${node.id}` : `Point ${i + 1} of ${node.id}`}
            />
          );
        })}
    </g>
  );
}

/** Installed: a green tick. */
function DoneBadge({ at, u }: { at: Pt; u: number }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`} pointerEvents="none" role="img" aria-label="installed">
      <circle r={8 * u} fill="#16a34a" stroke="#ffffff" strokeWidth={1.8 * u} />
      <path d={`M${-3.6 * u},${0.2 * u} L${-1 * u},${2.8 * u} L${3.8 * u},${-2.6 * u}`} fill="none" stroke="#ffffff" strokeWidth={2 * u} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** Needs fixing or replacing (flagged at take-down). */
function FixBadge({ at, u }: { at: Pt; u: number }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`} pointerEvents="none" role="img" aria-label="needs fixing">
      <circle r={8 * u} fill="#f59e0b" stroke="#ffffff" strokeWidth={1.8 * u} />
      <text y={4 * u} textAnchor="middle" fontSize={10 * u} fontWeight={800} fill="#3b2400">
        !
      </text>
    </g>
  );
}

/** The plug (male) end of a run: a plug body with two prongs pointing away from the run. */
function MalePlug(props: {
  at: Pt;
  next: Pt;
  u: number;
  label: string;
  /** The selected run's: drawn a little bigger. */
  big?: boolean;
  /** Not plugged into anything yet: an amber ring. */
  loose?: boolean;
  /** What a right-click or a held finger opens the menu for (D103). */
  menu?: string;
  onDown?: (e: RPointerEvent) => void;
  onMove?: (e: RPointerEvent) => void;
  onUp?: (e: RPointerEvent) => void;
}) {
  const { at, next, u, label, big } = props;
  // Pointing away from the run, as the plug hangs off the end of the strand.
  const angle = (Math.atan2(at[1] - next[1], at[0] - next[0]) * 180) / Math.PI;
  const s = (big ? 1.3 : 1) * u;
  const live = !!props.onDown;
  return (
    <g
      className={`male-plug${live ? ' grab' : ''}`}
      data-menu={props.menu}
      transform={`translate(${at[0]} ${at[1]}) rotate(${angle})`}
      pointerEvents={live ? undefined : 'none'}
      role={live ? 'button' : label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      onPointerDown={props.onDown}
      onPointerMove={props.onMove}
      onPointerUp={props.onUp}
    >
      {live && <circle r={22 * u} fill="transparent" />}
      {props.loose && <circle r={13 * s} fill="rgb(245 158 11 / 0.25)" stroke="#f59e0b" strokeWidth={2.2 * s} />}
      {/* The body, outlined in white so it reads on any photo; two prongs out the front. */}
      <rect x={-9 * s} y={-6.5 * s} width={13 * s} height={13 * s} rx={3 * s} fill="#111827" stroke="#ffffff" strokeWidth={2 * s} />
      <rect x={4 * s} y={-4.6 * s} width={7.5 * s} height={2.6 * s} rx={1 * s} fill="#e5e7eb" stroke="#111827" strokeWidth={0.8 * s} />
      <rect x={4 * s} y={2 * s} width={7.5 * s} height={2.6 * s} rx={1 * s} fill="#e5e7eb" stroke="#111827" strokeWidth={0.8 * s} />
    </g>
  );
}

/**
 * A female connector on a run: white with a green ring when open (something can plug in), dark
 * green when in use; "joined" when the next strand's plug sits in it, end to end.
 */
function Socket(props: {
  at: Pt;
  u: number;
  open: boolean;
  hot: boolean;
  label: string;
  joined?: boolean;
  big?: boolean;
  /** Open, while choosing what plugs in where: it pulses. */
  pulse?: boolean;
  /** What a right-click or a held finger opens the menu for (D103). */
  menu?: string;
  onDown?: (e: RPointerEvent) => void;
  onMove?: (e: RPointerEvent) => void;
  onUp?: (e: RPointerEvent) => void;
}) {
  const { at, u, open, hot, label, joined, big, pulse } = props;
  const s = (big ? 1.3 : 1) * u;
  const w = 18 * s;
  const h = 13 * s;
  const live = !!props.onDown;
  return (
    <g
      className={`socket${open ? ' open' : ''}${hot ? ' hot' : ''}${pulse ? ' pulse' : ''}${joined ? ' joined' : ''}`}
      data-menu={props.menu}
      transform={`translate(${at[0]} ${at[1]})`}
      role={live ? 'button' : undefined}
      aria-label={live ? label : undefined}
      aria-hidden={live ? undefined : true}
      pointerEvents={live ? undefined : 'none'}
      onPointerDown={props.onDown}
      onPointerMove={props.onMove}
      onPointerUp={props.onUp}
    >
      {live && <circle r={18 * u} fill="transparent" />}
      {open && <circle className="socket-ring" r={12.5 * s} fill="none" stroke="#16a34a" strokeWidth={2.5 * s} />}
      {joined && <rect x={-w / 2 - 8 * s} y={-5.5 * s} width={9 * s} height={11 * s} rx={2.5 * s} fill="#111827" stroke="#ffffff" strokeWidth={1.6 * s} />}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={3.5 * s}
        fill={open ? '#ffffff' : '#14532d'}
        stroke={hot ? '#2563eb' : open ? '#0f172a' : '#ffffff'}
        strokeWidth={(hot ? 3 : 1.8) * s}
      />
      <rect x={-4.6 * s} y={-3.2 * s} width={2.4 * s} height={6.4 * s} rx={1 * s} fill={open ? '#0f172a' : '#bbf7d0'} />
      <rect x={2.2 * s} y={-3.2 * s} width={2.4 * s} height={6.4 * s} rx={1 * s} fill={open ? '#0f172a' : '#bbf7d0'} />
    </g>
  );
}

/** The night shade: a small canvas stretched over the photo (see paintNightSky). */
const NightSky = forwardRef<HTMLCanvasElement, { view: PhotoView; level: number }>(function NightSky({ view, level }, ref) {
  const own = useRef<HTMLCanvasElement | null>(null);
  const w = 256;
  const h = Math.max(16, Math.round((w * view.height) / Math.max(1, view.width)));
  useLayoutEffect(() => {
    const ctx = own.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    paintNightSky(ctx, w, h, level);
  }, [w, h, level]);
  return (
    <canvas
      ref={(el) => {
        own.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      className="night-sky"
      width={w}
      height={h}
      aria-hidden="true"
    />
  );
});

/** Small arrows along the selected run, from its plug toward its end: the way power flows. */
export function FlowArrows({ pts, u }: { pts: Pt[]; u: number }) {
  const step = 64 * u;
  const out: { at: Pt; ang: number }[] = [];
  let next = step * 0.6;
  let walked = 0;
  for (let i = 1; i < pts.length && out.length < 80; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    while (next <= walked + len && out.length < 80) {
      const t = (next - walked) / (len || 1);
      out.push({ at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ang });
      next += step;
    }
    walked += len;
  }
  const d = `M${-3 * u},${-4 * u} L${2 * u},0 L${-3 * u},${4 * u}`;
  return (
    <g className="flow-arrows" pointerEvents="none" aria-hidden="true">
      {out.map((c, i) => (
        <g key={i} transform={`translate(${c.at[0]} ${c.at[1] - 9 * u}) rotate(${c.ang})`}>
          <path d={d} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={3.6 * u} strokeLinecap="round" strokeLinejoin="round" />
          <path d={d} fill="none" stroke="#fde68a" strokeWidth={1.8 * u} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
    </g>
  );
}

/** A small tag beside a connector: away from the run for a plug, above for a female. */
function ConnLabel({ at, away, below, u, text, open }: { at: Pt; away?: Pt; below?: boolean; u: number; text: string; open?: boolean }) {
  let dx = 0;
  let dy = (below ? 22 : -20) * u;
  if (away) {
    const d = Math.hypot(at[0] - away[0], at[1] - away[1]) || 1;
    dx = ((at[0] - away[0]) / d) * 26 * u;
    dy = ((at[1] - away[1]) / d) * 26 * u - 6 * u;
  }
  const w = (text.length * 6.3 + 14) * u;
  return (
    <g transform={`translate(${at[0] + dx} ${at[1] + dy})`} className="conn-label">
      <rect x={-w / 2} y={-8.5 * u} width={w} height={17 * u} rx={8.5 * u} fill={open ? '#dcfce7' : 'rgba(255,255,255,0.95)'} stroke={open ? '#16a34a' : '#0f172a'} strokeWidth={u} />
      <text y={4 * u} fontSize={11 * u} textAnchor="middle" fontWeight={700} fill={open ? '#14532d' : '#0f172a'}>
        {text}
      </text>
    </g>
  );
}

/**
 * A tag where something goes on to another photo (D89): what plugs in where, or a strand
 * drawn in parts carrying on. Tap it to open that photo with the item selected.
 */
function PhotoLinkTag({ link, u, hot, onTap }: { link: PhotoLink; u: number; hot?: boolean; onTap?: () => void }) {
  const out = link.kind === 'to' || link.kind === 'on';
  const text = `${out ? '' : '↩ '}${link.text}${out ? ' ↪' : ''}`;
  const w = (text.length * 6.4 + 16) * u;
  // Above a female something plugs into; otherwise below the point, clear of a run's label and
  // of a marker's own tag under it (the tag hid under this one: D106).
  const dy = (link.kind === 'to' ? -24 : 46) * u;
  return (
    <g
      className={`photo-link${hot ? ' hot' : ''}`}
      transform={`translate(${link.at[0]} ${link.at[1] + dy})`}
      role={onTap ? 'button' : 'img'}
      aria-label={`${
        link.kind === 'back'
          ? `${link.otherId} comes round from ${link.viewName}`
          : link.kind === 'on'
            ? `${link.otherId} goes on round to ${link.viewName}`
            : link.kind === 'from'
              ? `${link.nodeId} plugs into ${link.otherId} on ${link.viewName}`
              : `${link.otherId} on ${link.viewName} plugs in here`
      }: show it`}
      pointerEvents={onTap ? 'auto' : 'none'}
      onPointerDown={(e) => onTap && e.stopPropagation()}
      onPointerUp={(e) => {
        if (!onTap) return;
        e.stopPropagation();
        onTap();
      }}
    >
      <line x1={0} y1={0} x2={0} y2={-dy * 0.6} stroke="#0f172a" strokeWidth={1.5 * u} strokeDasharray={`${3 * u} ${2.5 * u}`} />
      <rect x={-w / 2} y={-10 * u} width={w} height={20 * u} rx={10 * u} fill={hot ? '#fef3c7' : '#eef2ff'} stroke={hot ? '#d97706' : '#4338ca'} strokeWidth={1.5 * u} />
      <text y={4.5 * u} fontSize={11.5 * u} textAnchor="middle" fontWeight={700} fill={hot ? '#78350f' : '#312e81'}>
        {text}
      </text>
    </g>
  );
}

/** The diamond mesh of net lights, clipped to the bush outline. */
function NetMesh({ id, ring, step, box, wire, width }: { id: string; ring: Pt[]; step: number; box: ReturnType<typeof bounds>; wire: string; width: number }) {
  const h = step / Math.SQRT2;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const segs: string[] = [];
  const x0 = box.x0 - step;
  const x1 = box.x1 + step;
  // Lines x - y = c and x + y = c through the lattice nodes, 2h apart.
  for (const dir of [1, -1]) {
    const c0 = dir === 1 ? cx - cy : cx + cy;
    const lo = dir === 1 ? box.x0 - box.y1 : box.x0 + box.y0;
    const hi = dir === 1 ? box.x1 - box.y0 : box.x1 + box.y1;
    for (let m = Math.floor((lo - c0) / (2 * h)) - 1; m <= Math.ceil((hi - c0) / (2 * h)) + 1; m++) {
      const c = c0 + 2 * m * h;
      const ya = dir === 1 ? x0 - c : c - x0;
      const yb = dir === 1 ? x1 - c : c - x1;
      segs.push(`M${x0.toFixed(1)},${ya.toFixed(1)} L${x1.toFixed(1)},${yb.toFixed(1)}`);
    }
  }
  const clip = `net-${id}`;
  return (
    <>
      <clipPath id={clip}>
        <path d={`M${ring.map((p) => p.join(',')).join(' L')} Z`} />
      </clipPath>
      <path d={segs.join(' ')} clipPath={`url(#${clip})`} fill="none" stroke={wire} strokeWidth={width} opacity={0.85} />
    </>
  );
}

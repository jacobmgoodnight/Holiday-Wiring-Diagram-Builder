import { type PointerEvent as RPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { KnownLength } from '../store/backend';
import { prettyPort } from '../diagram/layout';
import type { Target } from '../model/actions';
import type { Display, Measure, MeasuredLength, Placement, PhotoView } from '../model/types';
import { powerParent } from '../model/graph';
import {
  hasScale,
  gapFt,
  drawnAsLights,
  type Pt,
  areaStyle,
  bulbColors,
  cablePath,
  pointAlong,
  nearestOnPolyline,
  nearestOpenSocket,
  runStyle,
  shapePx,
  toFrac,
  toPx,
  wiringLines,
} from './geometry';
import { type LightOpts, LightOptions, lightOptsOf } from './LightOptions';
import { lookFor } from './lightOpts';
import { type EdgeMap, followEdge, snapPoint } from './edges';
import { loadEdgeMap } from '../browser/edgesLoader';
import { type RoofSegment, roofSegments, segmentToAdd } from './roofline';
import { type DrawShape, SHAPE_HINT } from './shapes';
import { installSteps } from '../export/installSteps';
import { bulbTally } from '../export/takeoff';
import { paintNightSky } from '../browser/night';
import { DEFAULT_NIGHT_LEVEL, nightVars } from './night';
import type { LightNode, PhotoIntent } from './intent';
import { BulbDefs, Lights } from './Lights';
import { Marker } from './Marker';
import { ConnLabel, FlowArrows, MalePlug, Socket } from './Connectors';
import { NightSky } from './NightSky';
import { MeasureBanner } from './MeasureBanner';
import { type PlugTarget, freeOutlets, plugTargetAt, portForTap } from './plugTargets';
import { itemPlugFor, placedOn, runConnectors } from './connectors';
import { type PinchStart, type Xf, boxToPhoto, fitScale, fitXf, panXf, pinchXf, resizedXf, wheelXf, zoomStep } from './viewport';
import {
  type ShapeMode,
  EMPTY_TRACE,
  addEdge,
  corners as cornersOf,
  measureTap,
  shapeTap,
  startOnFemale,
  tapPoint,
  tapsFor,
  traceTo,
  undoStep,
  withShapeTaps,
} from './trace';

// The photo editor's pieces live in their own modules; these names stay importable from here.
export type { LightNode, PhotoIntent } from './intent';
export { MEASURE_REFS, YARD_REFS } from './measureRefs';
export { BulbDefs, Lights } from './Lights';
export { Marker } from './Marker';

const FOLLOW_KEY = 'wiring-sketchpad.followEdges';
const readFollow = () => {
  try {
    return localStorage.getItem(FOLLOW_KEY) === '1';
  } catch {
    return false;
  }
};
const SUGGEST_KEY = 'wiring-sketchpad.suggestEdges';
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

const LEGEND_KEY = 'wiring-sketchpad.plugLegend';
const readLegend = () => {
  try {
    return localStorage.getItem(LEGEND_KEY) !== '0';
  } catch {
    return true;
  }
};

export interface PhotoEditorProps {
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
  onFinishRun: (intent: PhotoIntent, points: Pt[], opts?: LightOpts, snap?: Target) => void;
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
  /** Items that cannot be plug targets for the moving item. */
  blocked?: Set<string>;
  night: boolean;
  /** How dark the night preview is: 0 dusk to 1 night. */
  nightLevel?: number;
  onNightLevel?: (level: number) => void;
  wiring: boolean;
  fitKey: string;
}

const TAP_SLOP = 6;
/** Shape choices while drawing a run. */
const SHAPES: [DrawShape, string][] = [
  ['free', 'Free'],
  ['outline', '▭ Outline'],
  ['arch', '⌒ Arch'],
  ['wrap', '🌀 Wrap'],
];

export function PhotoEditor(props: PhotoEditorProps) {
  const { display, view, photoUrl, selectedId, intent, night, draftBase } = props;
  // Night is a preview: the lights only, no cables, tags or connectors.
  const wiring = props.wiring && !night;
  const box = useRef<HTMLDivElement>(null);
  const [xf, setXf] = useState<Xf>({ x: 0, y: 0, k: 0.3 });
  const xfRef = useRef(xf);
  xfRef.current = xf;
  /** The run being drawn (or the line being measured): its points, as fractions of the photo. */
  const [trace, setTrace] = useState(EMPTY_TRACE);
  const draft = trace.points;
  /** Drawing started on an open female: the new run plugs in there. */
  const snap = trace.snap;
  /** Bumped when the intent changes, so the Measure form starts afresh. */
  const [intentSeq, setIntentSeq] = useState(0);
  const [preview, setPreview] = useState<{ nodeId: string; placement: Placement } | null>(null);
  const [opts, setOpts] = useState<LightOpts | undefined>();
  /** Follow edges while drawing: snap taps to edges and trace the photo between them. */
  const [follow, setFollow] = useState(readFollow);
  const [edges, setEdges] = useState<EdgeMap | undefined>();
  /** Suggest the roof's long straight edges while drawing a run: one tap adds a whole edge. */
  const [suggest, setSuggest] = useState(readSuggest);
  /** Drawing a shape (window outline, arch, wrap) instead of tapping along. */
  const [shapeMode, setShapeMode] = useState<DrawShape>('free');
  /** Drawing a mega tree: tap its top, then both sides of the base. */
  const fanMode = intent?.type === 'draw' && !!intent.area && !!draftBase && areaStyle(draftBase) === 'fan';
  /** The shape being tapped (its taps make the run), if not tapping along. */
  const shapeKind: ShapeMode | undefined = fanMode ? 'fan' : shapeMode !== 'free' ? shapeMode : undefined;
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
  // ---- Fit the photo into the box.
  const boxSize = () => ({ w: box.current?.clientWidth ?? 0, h: box.current?.clientHeight ?? 0 });
  const fit = () => {
    if (box.current) setXf(fitXf(boxSize(), view));
  };
  useEffect(() => {
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
  }, [props.fitKey, view.id, view.width, view.height]);
  useEffect(() => {
    setTrace(EMPTY_TRACE);
    setShapeMode('free');
    setIntentSeq((n) => n + 1);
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
      setXf(resizedXf(xfRef.current, prev, { w, h }, view));
      prev = { w, h };
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view.id, view.width, view.height]);

  /** A point on screen as photo pixels. */
  const toImage = (clientX: number, clientY: number): Pt => {
    const r = box.current!.getBoundingClientRect();
    return boxToPhoto(xfRef.current, [clientX - r.left, clientY - r.top]);
  };
  const inPhoto = (p: Pt) => p[0] >= 0 && p[1] >= 0 && p[0] <= view.width && p[1] <= view.height;

  // ---- Background gestures: pan, pinch, wheel; a tap acts on the current intent.
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; moved: boolean; pinch?: PinchStart; pan?: Xf } | null>(null);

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

  const onDown = (e: RPointerEvent) => {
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
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g.pinch && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()];
      const r = box.current!.getBoundingClientRect();
      const mid: Pt = [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top];
      setXf(pinchXf(g.pinch, Math.hypot(a.x - b.x, a.y - b.y), mid, fitK()));
      return;
    }
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) > TAP_SLOP) g.moved = true;
    if (g.moved && g.pan) setXf(panXf(g.pan, dx, dy));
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
  const onWheel = (e: React.WheelEvent) => {
    const r = box.current!.getBoundingClientRect();
    setXf(wheelXf(xfRef.current, e.deltaY, [e.clientX - r.left, e.clientY - r.top], fitK()));
  };
  /** The zoom that fits the photo (zooming out stops at half of it). */
  const fitK = () => (box.current ? fitScale(boxSize(), view) : 0.2);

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
      setTrace((t) => shapeTap(t, toFrac(q, view), shapeKind!, view));
    } else if (intent.type === 'draw') {
      // Starting on an open female (the end of the last strand) plugs the new one in there.
      const s = draft.length ? undefined : nearestOpenSocket(display, view, p, 24 * u, intent.nodeId);
      const map = follow ? edges : undefined;
      if (s) setTrace((t) => startOnFemale(t, toFrac(s.at, view), { parent: s.parent, port: s.port }));
      else {
        // Snap the tap onto an edge, and follow the edge from the last point. The run ends on
        // the edge near the tap; from the first tap it may also start a little to the side, so
        // it stays on one edge (not when it starts on a socket: that end is plugged in).
        const r = 16 * u;
        if (!map || !draft.length) {
          const q = map ? snapPoint(map, p, r) : p;
          setTrace((t) => tapPoint(t, toFrac(q, view)));
        } else {
          const f = followEdge(map, toPx(draft[draft.length - 1], view), p, r, { freeStart: draft.length === 1 && !snap });
          setTrace((t) => traceTo(t, toFrac(f.start, view), f.points.map((x) => toFrac(x, view))));
        }
      }
    } else if (intent.type === 'scale') setTrace((t) => measureTap(t, f));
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
    setTrace((t) => addEdge(t, pts));
  };

  // ---- Marker and vertex drags (commit on release; a tap selects).
  // A whole light line or bush never moves by dragging (too easy to do by accident while
  // panning or zooming on a phone): a press on it pans and pinches like the photo, and a tap
  // selects it. Its points move one at a time once selected, or "Redraw on photo".
  const drag = useRef<{ id: string; start: Pt; base: Placement; vertex?: number; moved: boolean; passive?: boolean } | null>(null);
  const startDrag = (e: RPointerEvent, nodeId: string, base: Placement, vertex?: number) => {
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
      const points = d.vertex !== undefined ? d.base.points.map((q, i) => (i === d.vertex ? shift(q) : q)) : d.base.points.map(shift);
      next = { kind: d.base.kind, points };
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
          // On a run, the open female nearest the tap; on a zip cord, a new female where the item
          // is nearest (see plugIntoCord).
          props.onPlugInto(intent.nodeId, d.id, portForTap(display, view, d.id, toImage(e.clientX, e.clientY)));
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
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    sockDrag.current = { runId, port: spot.port, index: spot.index, childId: spot.childId, start: [e.clientX, e.clientY], moved: false };
  };
  const sockMove = (e: RPointerEvent) => {
    const s = sockDrag.current;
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
  /** What a plug dropped at `p` would plug into (reach shrinks as you zoom in). */
  const dropTarget = (runId: string, p: Pt): PlugTarget | undefined => plugTargetAt(display, view, runId, p, xfRef.current.k);
  const plugDown = (e: RPointerEvent, runId: string) => {
    if (intent) return; // while placing, drawing or plugging in, taps go to the photo
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    plugDrag.current = { runId, start: [e.clientX, e.clientY], moved: false };
  };
  const plugMove = (e: RPointerEvent) => {
    const g = plugDrag.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.start[0], e.clientY - g.start[1]) <= TAP_SLOP) return;
    g.moved = true;
    e.stopPropagation();
    const at = toImage(e.clientX, e.clientY);
    setPlugGhost({ runId: g.runId, at, target: dropTarget(g.runId, at) });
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
    const t = dropTarget(g.runId, toImage(e.clientX, e.clientY));
    if (t && !t.full) props.onPlugInto(g.runId, t.id, t.port);
  };

  // ---- Data to draw (a drag in progress shows where it will land, cables included).
  const live = useMemo(() => {
    if (!preview || !display.nodes[preview.nodeId]) return display;
    const n = display.nodes[preview.nodeId];
    return { ...display, nodes: { ...display.nodes, [n.id]: { ...n, placements: { ...n.placements, [view.id]: preview.placement } } } };
  }, [display, preview, view.id]);
  const placed = useMemo(() => placedOn(live, view.id, selectedId), [live, view.id, selectedId]);
  const lines = useMemo(() => (wiring ? wiringLines(live, view) : []), [live, view, wiring]);
  // Plugs and females to show: on every run while Wiring is on or while plugging in or drawing,
  // otherwise on the selected run.
  const sockets = useMemo(() => {
    if (night && !intent) return [];
    const all = intent?.type === 'move' || intent?.type === 'connect' || intent?.type === 'draw' || (wiring && !intent);
    const only = intent?.type === 'splice' ? intent.nodeId : !intent ? selectedId : undefined;
    return runConnectors(live, view, { all, only });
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
    if (night) return [];
    return placed.flatMap((p) => {
      const plug = wiring || p.node.id === selectedId ? itemPlugFor(live, view, p, r) : undefined;
      return plug ? [plug] : [];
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
    }, 7000);
    return () => window.clearTimeout(t);
  }, [keyShown, legendOpen]);

  const k = xf.k;
  const u = 1 / k; // one screen pixel in photo pixels
  // Short tags (the ID; the selected one says more) and smaller connectors, on a phone or a
  // computer, until zoomed well in.
  const compact = view.width * k < ((box.current?.clientWidth ?? 1000) < 720 ? 1100 : 1700);
  const cu = compact ? u * 0.8 : u;
  const ub = 1 / zoomStep(k);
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


  const drawing = intent?.type === 'draw' ? intent : undefined;
  const draftNode = drawing && draftBase ? { ...draftBase, ...(opts ?? {}) } : undefined;
  const draftPlacement: Placement | undefined =
    drawing && draft.length >= (drawing.area ? 3 : 2) ? { kind: drawing.area ? 'area' : 'path', points: draft } : undefined;
  const corners = cornersOf(trace);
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

  const lightsProps = (node: LightNode, placement: Placement) => ({ node, placement, view, u, ub, night, grad });

  return (
    <div ref={photoRoot} className={`photo${night ? ' night' : ''}`} style={night ? nightStyle(props.nightLevel ?? DEFAULT_NIGHT_LEVEL) : undefined}>
      <div
        className={`photo-box${intent ? ' armed' : ''}`}
        ref={box}
        onPointerDownCapture={holdDown}
        onPointerMoveCapture={holdMove}
        onPointerUpCapture={holdUp}
        onPointerCancelCapture={() => endHold()}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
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
                  hideLabel={night}
                  compact={compact}
                  selected={node.id === selectedId}
                  editable={node.id === selectedId && !intent}
                  dim={!!movingId && (node.id === movingId || !!props.blocked?.has(node.id))}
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
              return (
                <g key={`w-${l.childId}`} className={`cable${hot ? ' hot' : ''}${l.short ? ' short' : ''}`} pointerEvents="none">
                  <path d={d} fill="none" stroke={hot ? '#f59e0b' : 'rgba(0,0,0,0.55)'} strokeWidth={(hot ? 6 : 4.2) * u} strokeLinecap="round" />
                  <path
                    className="wire-line"
                    data-wire={`${l.parentId}>${l.childId}`}
                    d={d}
                    fill="none"
                    stroke={l.color}
                    strokeWidth={2.4 * u}
                    strokeLinecap="round"
                  />
                  {l.short && <path d={d} fill="none" stroke="#dc2626" strokeWidth={2.4 * u} strokeDasharray={`${6 * u} ${5 * u}`} strokeLinecap="round" />}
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
                  hideLabel={night}
                  compact={compact}
                  selected={node.id === selectedId}
                  editable={node.id === selectedId && !intent}
                  dim={!!movingId && (node.id === movingId || !!props.blocked?.has(node.id))}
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
                  dim={!!movingId && (node.id === movingId || !!props.blocked?.has(node.id))}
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
                    onDown={(e) => sockDown(e, runId, sp)}
                    onMove={sockMove}
                    onUp={sockUp}
                  />
                );
              }),
            )}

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
                const text = `${m.name ? `${m.name} ` : ''}${+m.ft.toFixed(2)} ft`;
                return (
                  <g key={`m${i}`} className="draft scale saved">
                    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={2.5 * u} />
                    <g transform={`translate(${mid[0]} ${mid[1] - 14 * u})`}>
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
        {photoBulbs.runs > 0 && !night && (!intent || intent.type === 'draw') && (
          <div className="bulb-note" role="status" aria-label="Bulbs on this photo">
            💡{' '}
            {photoBulbs.bulbs > 0
              ? `${photoBulbs.approx ? '~' : ''}${photoBulbs.bulbs.toLocaleString()} bulbs${photoBulbs.counted < photoBulbs.runs ? ` · ${photoBulbs.runs - photoBulbs.counted} not measured` : ''}`
              : 'Measure the photo to count bulbs'}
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
            ?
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
                onClick={() =>
                  // A shape takes back its last tap; a traced stretch goes back in one step.
                  setTrace((t) => (shapeKind ? withShapeTaps(t, t.taps.slice(0, -1), shapeKind, view) : undoStep(t)))
                }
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
                        setTrace(EMPTY_TRACE);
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
                disabled={shapeKind ? trace.taps.length < tapsFor(shapeKind) : draft.length < (drawing.area ? 3 : 2)}
                onClick={() => props.onFinishRun(drawing, draft, opts, snap)}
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
            <MeasureBanner
              key={intentSeq}
              view={view}
              line={draft.length === 2 ? [draft[0], draft[1]] : undefined}
              onAddMeasure={props.onAddMeasure}
              onRemoveMeasure={props.onRemoveMeasure}
              knownLengths={props.knownLengths}
              onMeasureFromAbove={props.onMeasureFromAbove}
              maps={props.maps}
            />
          )}
          {intent.type === 'move' && (
            <span>
              Tap what <b>{intent.nodeId}</b> plugs into{intent.fresh ? ' to run its cord' : ''}. On a run, tap near the female it uses.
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
                  ✓ {install.next.id} is up
                </button>
              )}
              <button type="button" onClick={props.onCancelIntent}>
                Done
              </button>
            </>
          )}
          {!drawing && intent.type !== 'splice' && intent.type !== 'install' && (
            <button type="button" onClick={props.onCancelIntent}>
              {intent.type === 'move' && intent.fresh ? 'Later' : 'Cancel'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

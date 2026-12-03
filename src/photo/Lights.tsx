/**
 * Light runs and lit bushes on the photo, drawn like the real thing (bulbs, icicle drops, stakes,
 * nets, mega trees), and the bulb shapes they use. Also used by saved pictures (Picture.tsx).
 */
import { type PointerEvent as RPointerEvent, useMemo } from 'react';
import type { DisplayNode, Placement, PhotoView } from '../model/types';
import {
  type Pt,
  areaBulbs,
  areaStyle,
  bounds,
  bulbColors,
  bulbSpacingPx,
  footPx,
  pointsAlong,
  runStyle,
  scaleOnFor,
  shapePx,
  toPx,
  wireColorOf,
} from './geometry';
import type { LightNode } from './intent';
import { DoneBadge, FixBadge } from './Marker';
import { placedMeasure, placedMeasureText } from './runMeasure';
import { MEGA_TREE_STRANDS, megaTreeStrands } from './shapes';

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

export interface LightsProps {
  node: LightNode;
  placement: Placement;
  view: PhotoView;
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
  onDown?: (e: RPointerEvent, vertex?: number) => void;
  onMove?: (e: RPointerEvent) => void;
  onUp?: (e: RPointerEvent) => void;
}

const DROPS = [6, 10, 14, 8, 12, 7, 11];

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
  const wireW = cord ? Math.max(0.35 * inch, 2.4 * ub) : Math.max(0.28 * inch, 1.3 * ub);
  const sym = shapeKind === 'c9' ? 'bulb-c9' : 'bulb-mini';
  const lit = night ? '-lit' : '';
  const fid = `${node.id}${draft ? '-draft' : ''}`;

  // Label: ID, and the length and bulb count (or bush size) once there is a scale (worked out
  // in one place, so the tag, "Use ~N ft as length" and the shopping list agree).
  const info = shape.length > 1 ? placedMeasureText(placedMeasure(node, placement, view)) : '';
  const label = `${draft ? 'New' : node.id}${compact && !selected && !draft ? '' : info}`;
  const labelW = (label.length * 7.4 + 12) * u;
  const [lx, ly] = shape[0] ?? [0, 0];
  const lift = shapeKind === 'c9' && !area ? 2.4 * w + (style === 'pathway' ? Math.max(6 * inch, 2.2 * w) : 0) : 0;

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
            {/* White wire (white zip cord, white-wire strings) keeps a thin dark edge, so it shows on pale trim. */}
            {pale && <polyline points={line} fill="none" stroke="rgba(15,23,42,0.55)" strokeWidth={wireW + 1.6 * u} strokeLinecap="round" strokeLinejoin="round" />}
            <polyline points={line} fill="none" stroke={wire} strokeWidth={wireW} strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {style === 'plain' && !area && !cord && <polyline points={line} fill="none" stroke={colors[0]} strokeWidth={5 * u} strokeDasharray={`${2 * u} ${6 * u}`} strokeLinecap="round" />}
        {body}
        <g transform={`translate(${lx} ${ly - 18 * u - lift})`} display={hideLabel ? 'none' : undefined}>
          <rect x={-labelW / 2} y={-12 * u} width={labelW} height={18 * u} rx={5 * u} fill="rgba(255,255,255,0.92)" stroke="#475569" strokeWidth={u} />
          <text y={1.5 * u} fontSize={12 * u} textAnchor="middle" fontWeight={700} fill="#0f172a" fontFamily="ui-monospace, Menlo, monospace">
            {label}
          </text>
          {!draft && (node as DisplayNode).status !== undefined && (node as DisplayNode).status !== 'planned' && <DoneBadge at={[labelW / 2 + 2 * u, -3 * u]} u={u} />}
          {!draft && (node as DisplayNode).fix && <FixBadge at={[-labelW / 2 - 2 * u, -3 * u]} u={u} />}
        </g>
      </g>
      {editable &&
        placement.kind !== 'point' &&
        placement.points.map((p, i) => {
          const [x, y] = toPx(p, view);
          return (
            <circle
              key={`v${i}`}
              className="vertex"
              cx={x}
              cy={y}
              r={9 * u}
              strokeWidth={2.5 * u}
              onPointerDown={(e) => onDown?.(e, i)}
              aria-label={`Point ${i + 1} of ${node.id}`}
            />
          );
        })}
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

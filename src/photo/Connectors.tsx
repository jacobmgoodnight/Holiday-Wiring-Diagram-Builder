/** Plugs, females and the marks around them on the photo (drawn in photo pixels; `u` is one screen pixel). */
import type { PointerEvent as RPointerEvent } from 'react';
import type { Pt } from './geometry';

/** The plug (male) end of a run: a plug body with two prongs pointing away from the run. */
export function MalePlug(props: {
  at: Pt;
  next: Pt;
  u: number;
  label: string;
  /** The selected run's: drawn a little bigger. */
  big?: boolean;
  /** Not plugged into anything yet: an amber ring. */
  loose?: boolean;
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
export function Socket(props: {
  at: Pt;
  u: number;
  open: boolean;
  hot: boolean;
  label: string;
  joined?: boolean;
  big?: boolean;
  /** Open, while choosing what plugs in where: it pulses. */
  pulse?: boolean;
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
export function ConnLabel({ at, away, below, u, text, open }: { at: Pt; away?: Pt; below?: boolean; u: number; text: string; open?: boolean }) {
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

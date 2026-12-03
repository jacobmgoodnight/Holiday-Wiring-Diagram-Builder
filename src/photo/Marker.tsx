/** An item placed on the photo as a marker (outlets, inflatables, props, splitters), and its badges. */
import type { PointerEvent as RPointerEvent } from 'react';
import { toneOf } from '../diagram/layout';
import { TONE_COLORS } from '../diagram/svg';
import type { DisplayNode } from '../model/types';
import { iconFor } from '../presets/custom';
import type { Pt } from './geometry';

export interface MarkerProps {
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

export function Marker({ node, at, r, u, night, selected, target, dim, onDown, onMove, onUp }: MarkerProps) {
  const c = TONE_COLORS[toneOf(node)];
  const labelW = (node.id.length * 8 + 12) * u;
  if (night) {
    // Lit things (inflatables, props, lights) stay clear; power gear (outlets, cords, splitters) fades away.
    const lit = node.kind === 'load';
    return (
      <g
        className={`marker night${selected ? ' selected' : ''}`}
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
        {node.id}
      </text>
      {node.status !== 'planned' && <DoneBadge at={[r * 0.8, -r * 0.8]} u={u} />}
      {node.fix && <FixBadge at={[-r * 0.8, -r * 0.8]} u={u} />}
    </g>
  );
}

/** Installed: a green tick. */
export function DoneBadge({ at, u }: { at: Pt; u: number }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`} pointerEvents="none" role="img" aria-label="installed">
      <circle r={8 * u} fill="#16a34a" stroke="#ffffff" strokeWidth={1.8 * u} />
      <path d={`M${-3.6 * u},${0.2 * u} L${-1 * u},${2.8 * u} L${3.8 * u},${-2.6 * u}`} fill="none" stroke="#ffffff" strokeWidth={2 * u} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** Needs fixing or replacing (flagged at take-down). */
export function FixBadge({ at, u }: { at: Pt; u: number }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`} pointerEvents="none" role="img" aria-label="needs fixing">
      <circle r={8 * u} fill="#f59e0b" stroke="#ffffff" strokeWidth={1.8 * u} />
      <text y={4 * u} textAnchor="middle" fontSize={10 * u} fontWeight={800} fill="#3b2400">
        !
      </text>
    </g>
  );
}

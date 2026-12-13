/**
 * A small aerial map (no map library): 256-pixel Web Mercator tiles from the chosen source, drag
 * to pan, pinch, scroll or + and − to zoom, and a tap reports the spot tapped. Above the highest
 * zoom a source has its own pixels for, its tiles are drawn bigger. The runs measured so far and
 * the one being tapped are drawn over the photo.
 *
 * Two quick taps are two points on a roof edge, so there is no double-tap zoom.
 */
import { type PointerEvent as RPointerEvent, useEffect, useRef, useState } from 'react';
import type { AerialRun } from '../model/types';
import { type AerialSource, type LatLng, SOURCES, TILE, feetText, isOutline, project, tileUrl, unproject } from './aerial';
import { noAutoscroll, otherButton, released } from './pointer';

interface Props {
  source: AerialSource;
  center: [number, number];
  zoom: number;
  onView: (center: [number, number], zoom: number) => void;
  runs: AerialRun[];
  draft: [number, number][];
  selected?: string;
  onTap: (p: [number, number]) => void;
  onPickRun: (id: string) => void;
  /** The photos are not loading: offer the other source. */
  onOtherSource?: () => void;
}

const SLOP = 6;

/** At most this many tiles in view (a source's tiles are drawn no smaller than half size). */
const MAX_TILES = 120;

export function AerialMap(props: Props) {
  const { source, center, runs, draft, selected } = props;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [failed, setFailed] = useState(0);
  const spec = SOURCES[source];
  const clampZ = (z: number) => Math.max(spec.min, Math.min(spec.max, z));
  // Never below the zooms the source has (Indiana's starts at 10): far out, it would be hundreds of tiles.
  const zoom = clampZ(props.zoom);

  // When the panel below grows or shrinks, the photo stays where it is on screen (its top edge
  // fixed), so a point just tapped doesn't jump; the panel only covers or uncovers the bottom.
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let prev = { w: 0, h: 0 };
    const read = () => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      if (next.w === prev.w && next.h === prev.h) return;
      if (prev.w && prev.h) {
        const v = viewRef.current;
        const c0 = project(v.center, v.zoom);
        latest.current.onView(unproject([c0[0] + (next.w - prev.w) / 2, c0[1] + (next.h - prev.h) / 2], v.zoom), v.zoom);
      }
      prev = next;
      setSize(next);
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setFailed(0), [source]);

  // The view in a ref too, so gestures always start from the latest one.
  const viewRef = useRef({ center, zoom });
  viewRef.current = { center, zoom };
  const { w, h } = size;
  const c = project(center, zoom);
  const toScreen = (p: LatLng): [number, number] => {
    const q = project(p, zoom);
    return [q[0] - c[0] + w / 2, q[1] - c[1] + h / 2];
  };
  const at = (sx: number, sy: number, v = viewRef.current): [number, number] => {
    const vc = project(v.center, v.zoom);
    return unproject([vc[0] + sx - w / 2, vc[1] + sy - h / 2], v.zoom);
  };
  /** Zoom to z keeping the spot under (sx, sy) where it is. */
  const zoomAbout = (z: number, sx: number, sy: number, v = viewRef.current) => {
    const nz = clampZ(z);
    const anchor = at(sx, sy, v);
    const a = project(anchor, nz);
    props.onView(unproject([a[0] - (sx - w / 2), a[1] - (sy - h / 2)], nz), nz);
  };

  // ---- Gestures.
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef<{ x: number; y: number; moved: boolean; v: { center: [number, number]; zoom: number }; pinch?: { d0: number; mx: number; my: number } } | null>(null);
  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: RPointerEvent) => {
    if (otherButton(e)) return; // the main button only (D105)
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, local(e));
    const pts = [...ptrs.current.values()];
    if (pts.length === 1) g.current = { ...pts[0], moved: false, v: viewRef.current };
    else if (pts.length === 2) {
      const [a, b] = pts;
      g.current = { x: 0, y: 0, moved: true, v: viewRef.current, pinch: { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 } };
    }
  };
  const onMove = (e: RPointerEvent) => {
    if (!ptrs.current.has(e.pointerId) || !g.current) return;
    if (released(e)) {
      forget(e.pointerId); // the button came up where the page couldn't see it
      return;
    }
    ptrs.current.set(e.pointerId, local(e));
    const s = g.current;
    const pts = [...ptrs.current.values()];
    if (s.pinch && pts.length >= 2) {
      const [a, b] = pts;
      const z = s.v.zoom + Math.log2(Math.hypot(a.x - b.x, a.y - b.y) / s.pinch.d0);
      // The spot that was under the fingers stays under them as they move apart and around.
      const anchor = at(s.pinch.mx, s.pinch.my, s.v);
      const nz = clampZ(z);
      const p = project(anchor, nz);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      props.onView(unproject([p[0] - (mx - w / 2), p[1] - (my - h / 2)], nz), nz);
      return;
    }
    const p = local(e);
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    if (!s.moved && Math.hypot(dx, dy) > SLOP) s.moved = true;
    if (s.moved && !s.pinch) {
      const vc = project(s.v.center, s.v.zoom);
      props.onView(unproject([vc[0] - dx, vc[1] - dy], s.v.zoom), s.v.zoom);
    }
  };
  const onUp = (e: RPointerEvent) => {
    const s = g.current;
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size) return;
    g.current = null;
    if (!s || s.moved) return;
    const p = local(e);
    props.onTap(at(p.x, p.y));
  };
  /** A press that ended without a lift to act on (cancelled, lost): no tap. */
  const forget = (id: number) => {
    if (ptrs.current.delete(id) && !ptrs.current.size) g.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    const p = local(e);
    zoomAbout(viewRef.current.zoom - e.deltaY * 0.002, p.x, p.y);
  };

  // ---- Tiles: this zoom's, over the next zoom out's while they load. A source drawn in blocks
  // (Indiana: 4 × 4 tiles a picture) is requested on the grid of a lower zoom.
  const off = Math.log2(spec.block);
  const layer = (tz: number) => {
    if (!w || !h || tz < spec.min - off) return [];
    const k = 2 ** (zoom - tz);
    const ct = project(center, tz);
    const n = 2 ** tz;
    const x0 = Math.floor((ct[0] - w / 2 / k) / TILE);
    const x1 = Math.floor((ct[0] + w / 2 / k) / TILE);
    const y0 = Math.max(0, Math.floor((ct[1] - h / 2 / k) / TILE));
    const y1 = Math.min(n - 1, Math.floor((ct[1] + h / 2 / k) / TILE));
    const out: { key: string; src: string; left: number; top: number; size: number }[] = [];
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_TILES) return out;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const wx = ((x % n) + n) % n;
        out.push({
          key: `${source}/${tz}/${x}/${y}`,
          src: tileUrl(source, tz, wx, y),
          left: (x * TILE - ct[0]) * k + w / 2,
          top: (y * TILE - ct[1]) * k + h / 2,
          size: TILE * k,
        });
      }
    return out;
  };
  const tz = Math.max(spec.min, Math.min(spec.native, Math.round(zoom))) - off;
  const tiles = [...layer(tz - 1).map((t) => ({ ...t, under: true })), ...layer(tz).map((t) => ({ ...t, under: false }))];

  // A picture that hasn't come in 10 seconds after the map stops moving is asked for again (twice
  // at most): Indiana's server sometimes leaves one hanging while the rest come in.
  const loaded = useRef(new Set<string>());
  const [retries, setRetries] = useState<Record<string, number>>({});
  const keys = tiles.map((t) => t.key).join('|');
  useEffect(() => {
    const t = window.setTimeout(() => {
      const late = keys.split('|').filter((k) => k && !loaded.current.has(k) && (retries[k] ?? 0) < 2);
      if (late.length) setRetries((r) => Object.fromEntries([...Object.entries(r), ...late.map((k) => [k, (r[k] ?? 0) + 1] as const)]));
    }, 10_000);
    return () => window.clearTimeout(t);
  }, [keys, retries]);

  const line = (pts: LatLng[]) => pts.map((p) => toScreen(p).join(',')).join(' ');
  const mid = (pts: LatLng[]): [number, number] => {
    const s = pts.map(toScreen);
    if (s.length > 2) return [s.reduce((a, p) => a + p[0], 0) / s.length, s.reduce((a, p) => a + p[1], 0) / s.length];
    return [(s[0][0] + s[s.length - 1][0]) / 2, (s[0][1] + s[s.length - 1][1]) / 2];
  };

  return (
    <div
      className="aerial-map"
      ref={box}
      role="application"
      aria-label="Aerial photo: drag to move, pinch or scroll to zoom, tap along a roof edge to measure it"
      onMouseDown={noAutoscroll}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={(e) => forget(e.pointerId)}
      onLostPointerCapture={(e) => forget(e.pointerId)}
      onWheel={onWheel}
    >
      {tiles.map((t) => (
        <img
          key={t.key}
          className={t.under ? 'under' : undefined}
          src={retries[t.key] ? `${t.src}${t.src.includes('?') ? '&' : '?'}retry=${retries[t.key]}` : t.src}
          alt=""
          draggable={false}
          style={{ left: t.left, top: t.top, width: t.size + 0.5, height: t.size + 0.5 }}
          onLoad={() => loaded.current.add(t.key)}
          onError={() => !t.under && setFailed((f) => f + 1)}
        />
      ))}
      <svg className="aerial-svg" width={w} height={h}>
        {runs.map((r) => {
          const pts = r.points;
          const on = r.id === selected;
          const color = isOutline(r) ? '#9be38a' : r.kind === 'sloped' ? '#ffb347' : '#ffdc98';
          const [lx, ly] = mid(pts);
          const label = `${r.name} · ${feetText(r)}`;
          const Shape = isOutline(r) ? 'polygon' : 'polyline';
          return (
            <g
              key={r.id}
              className="aerial-run"
              role="button"
              aria-label={`Run ${label}`}
              pointerEvents={draft.length ? 'none' : undefined}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => {
                e.stopPropagation();
                props.onPickRun(r.id);
              }}
            >
              <Shape points={line(pts)} fill="none" stroke="transparent" strokeWidth={22} />
              <Shape
                points={line(pts)}
                fill={isOutline(r) ? 'rgb(155 227 138 / 0.22)' : 'none'}
                stroke={color}
                strokeWidth={on ? 6 : 4}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <g transform={`translate(${lx} ${ly})`} pointerEvents="none">
                <rect x={-(label.length * 3.4 + 6)} y={-10} width={label.length * 6.8 + 12} height={19} rx={5} fill="rgb(15 23 42 / 0.8)" />
                <text y={4} fontSize={11.5} textAnchor="middle" fill="#fff" fontWeight={700}>
                  {label}
                </text>
              </g>
            </g>
          );
        })}
        {draft.length > 0 && (
          <g pointerEvents="none" className="aerial-draft">
            <polyline points={line(draft)} fill="none" stroke="#fff" strokeWidth={3} strokeDasharray="8 6" />
            {draft.map((p, i) => {
              const [x, y] = toScreen(p);
              return <circle key={i} cx={x} cy={y} r={6} fill="#fff" stroke="#14352f" strokeWidth={2} />;
            })}
          </g>
        )}
      </svg>
      <div className="aerial-crosshair" aria-hidden="true" />
      <div className="aerial-zoom" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Zoom in" onClick={() => zoomAbout(Math.round(zoom) + 1, w / 2, h / 2)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomAbout(Math.round(zoom) - 1, w / 2, h / 2)}>
          −
        </button>
      </div>
      {failed > 1 && (
        <div className="aerial-failed" role="status" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          {source === 'in'
            ? "Indiana's aerial photos are not loading (its server may be busy, or the house is outside Indiana). "
            : 'The aerial photos are not loading. Check the connection. '}
          {props.onOtherSource && (
            <button type="button" className="link" onClick={props.onOtherSource}>
              Use {source === 'in' ? 'USGS' : "Indiana's"} photos
            </button>
          )}
        </div>
      )}
    </div>
  );
}

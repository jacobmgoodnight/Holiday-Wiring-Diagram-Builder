import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { downloadBlob, fileSlug } from '../browser/exportImage';
import type { Display, DisplayNode, Placement, PhotoView } from '../model/types';
import { Sheet } from '../ui/Sheet';
import { plugPoint, shapePx, bulbColors, cablePath, toPx, wiringLines } from './geometry';
import { FlowArrows, BulbDefs, Lights, Marker } from './PhotoEditor';
import { paintNightSky } from '../browser/night';
import { tieHex, tiesFor } from '../export/ties';
import { TieMark } from './TieMark';
import { tieMarks } from './tieMarks';
import { cablePin, fieldBadges, type FieldPin } from './fieldBadges';
import { DEFAULT_NIGHT_LEVEL } from './night';

export interface PictureOptions {
  night: boolean;
  /** How dark at night: 0 dusk to 1 night (as on screen). */
  level?: number;
  /** Item markers and run labels. */
  items: boolean;
  /** Cables between items. */
  cables: boolean;
  /** Numbered badges (install sheet): item ID → step number. */
  numbers?: Record<string, number>;
  /** Tote map uses the IDs printed beside the contents, even without tie colors. */
  itemIds?: boolean;
  /**
   * Installer guides show marks beside the items and trace their strand colors.
   * Off by default and never shown at night.
   */
  ties?: boolean;
  /** Explicit field-sheet scope, including an empty tote. */
  only?: string[];
}

const none = () => {};

/** The photo's overlay as a standalone SVG, sized for the full photo (no zoom). */
export function MockupSvg({ display, view, night, items, cables, numbers, itemIds, ties, only }: { display: Display; view: PhotoView } & PictureOptions) {
  const field = !night && !!(numbers || itemIds);
  // Printed maps use larger marks than the editor's shareable pictures.
  const u = Math.max(view.width, view.height) / (field || ties ? 890 : 1400);
  const scope = only && !night ? new Set(only) : undefined;
  const visible = (id: string) => !scope || scope.has(id);
  const placed: { node: DisplayNode; placement: Placement }[] = [];
  for (const n of Object.values(display.nodes)) {
    const p = n.placements?.[view.id];
    // Zip cord drawn along the house is wiring: shown with the cords.
    if (p && visible(n.id) && !(ties && n.retired) && (cables || n.kind !== 'cord')) placed.push({ node: n, placement: p });
  }
  const layer = (p: Placement) => (p.kind === 'area' ? 0 : p.kind === 'path' ? 1 : 2);
  placed.sort((a, b) => layer(a.placement) - layer(b.placement));
  const colors = [...new Set(placed.filter((x) => x.placement.kind !== 'point').flatMap((x) => bulbColors(x.node)))];
  const grad = (c: string) => `bc${Math.max(0, colors.indexOf(c))}`;
  const lines = cables ? wiringLines(display, view).filter(l => (!ties || !display.nodes[l.childId]?.retired) && (visible(l.childId) || l.via.some(visible))) : [];
  const pins = new Map<string, FieldPin>();
  if (field) {
    const mark = (id: string, at: FieldPin['at'], path?: FieldPin['path']) => {
      const label = numbers ? numbers[id]?.toString() : id;
      if (label && !pins.has(id)) pins.set(id, { id, label, at, path });
    };
    for (const { node, placement } of placed) {
      const path = placement.kind === 'path' ? shapePx(placement, view, node.smooth) : undefined;
      mark(node.id, plugPoint(placement, view), path);
    }
    for (const line of lines) {
      line.via.forEach((id, i) => {
        if (visible(id) && !display.nodes[id]?.retired && !display.nodes[id]?.placements?.[view.id]) {
          mark(id, cablePin(line, (i + 1) / (line.via.length + 1)));
        }
      });
    }
  }
  const badges = fieldBadges([...pins.values()], view.width, view.height, u);
  const lights = (node: DisplayNode, placement: Placement) => (
    <Lights key={node.id} node={node} placement={placement} view={view} u={u} ub={u} night={night} grad={grad} guideColor={ties && !night ? tieHex(tiesFor(display, node.id)?.color) : undefined} hideLabel={field || !items} />
  );
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={view.width} height={view.height} viewBox={`0 0 ${view.width} ${view.height}`}>
      <BulbDefs colors={colors} />
      {placed.filter((x) => x.placement.kind === 'area').map((x) => lights(x.node, x.placement))}
      {lines.map((l) => {
        const d = cablePath(l.from, l.to);
        const via = l.via.filter(id => visible(id) && !display.nodes[id]?.retired);
        const color = ties && !night && via.length === 1 ? tieHex(tiesFor(display, via[0])?.color) : undefined;
        return (
          <g key={l.childId} opacity={night ? 0.6 : 1}>
            <path d={d} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={4.2 * u} strokeLinecap="round" />
            <path d={d} fill="none" stroke={color ?? l.color} strokeWidth={2.4 * u} strokeLinecap="round" />
          </g>
        );
      })}
      {placed.filter((x) => x.placement.kind === 'path').map((x) => lights(x.node, x.placement))}
      {ties && !night && placed.map(({node,placement}) => placement.kind === 'path'
        ? <FlowArrows key={'flow-'+node.id} pts={shapePx(placement,view,node.smooth) ?? []} u={u}/> : null)}
      {items && !field &&
        placed.map(({ node, placement }) =>
          placement.kind === 'point' ? (
            <Marker key={node.id} node={node} at={toPx([placement.x, placement.y], view)} r={17 * u} u={u} night={night} selected={false} target={false} dim={false} onDown={none} onMove={none} onUp={none} />
          ) : null,
        )}
      {field && (
        <g transform={`scale(${u})`} fontFamily="system-ui, sans-serif" fontWeight={800} fontSize={13} textAnchor="middle">
          {badges.map(({ id, at, x, y }) => (
            <g key={id}>
              <path d={`M${at[0]} ${at[1]} L${x} ${y}`} stroke="white" strokeWidth={4} />
              <path d={`M${at[0]} ${at[1]} L${x} ${y}`} stroke="#162d50" strokeWidth={1.8} />
              <circle cx={at[0]} cy={at[1]} r={3} fill="#162d50" stroke="white" strokeWidth={1.2} />
            </g>
          ))}
          {badges.map(({ id, label, x, y, half }) => (
            <g key={id} data-field-badge={id} transform={`translate(${x} ${y})`}>
              <rect x={-half} y={-12} width={half * 2} height={24} rx={numbers ? 12 : 6}
                fill={numbers ? '#1d4ed8' : '#122d43'} stroke="white" strokeWidth={2} />
              <text y={4.5} fill="white">{label}</text>
            </g>
          ))}
        </g>
      )}
      {!field && tieMarks(display, view, { night, ties }, u).filter(m=>visible(m.id)).map((m) => (
        <TieMark key={`t-${m.id}`} ties={m.ties} at={m.at} u={u} />
      ))}
    </svg>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not draw the picture'));
    img.src = src;
  });
}

/**
 * The photo with its lights drawn on, as a JPEG at the photo's own size. The night look
 * darkens the photo the way the on-screen preview does.
 */
export async function renderPicture(display: Display, view: PhotoView, photoUrl: string, opts: PictureOptions): Promise<Blob> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;width:1px;height:1px;overflow:hidden';
  document.body.appendChild(host);
  const root = createRoot(host);
  let markup: string;
  try {
    // Out of whatever React is doing now (an effect), so the render can happen right away.
    await new Promise((r) => setTimeout(r));
    flushSync(() => root.render(<MockupSvg display={display} view={view} {...opts} />));
    let svg = host.querySelector('svg');
    for (let i = 0; !svg && i < 20; i++) {
      await new Promise((r) => setTimeout(r, 16));
      svg = host.querySelector('svg');
    }
    if (!svg) throw new Error('Could not draw the picture');
    markup = new XMLSerializer().serializeToString(svg);
  } finally {
    root.unmount();
    host.remove();
  }
  const overlayUrl = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const [photo, overlay] = await Promise.all([loadImage(photoUrl), loadImage(overlayUrl)]);
    const canvas = document.createElement('canvas');
    canvas.width = view.width;
    canvas.height = view.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot make pictures');
    ctx.drawImage(photo, 0, 0, view.width, view.height);
    if (opts.night) {
      // The same look as on screen.
      paintNightSky(ctx, view.width, view.height, opts.level ?? DEFAULT_NIGHT_LEVEL);
      // The lights add light, as on screen.
      ctx.globalCompositeOperation = 'screen';
    }
    ctx.drawImage(overlay, 0, 0, view.width, view.height);
    ctx.globalCompositeOperation = 'source-over';
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the picture'))), 'image/jpeg', 0.92));
  } finally {
    URL.revokeObjectURL(overlayUrl);
  }
}

interface Props {
  display: Display;
  view: PhotoView;
  photoUrl?: string;
  /** Start with the night look when the photo is showing it. */
  night: boolean;
  /** How dark, as on screen. */
  nightLevel?: number;
  onClose: () => void;
}

/** "Save picture": the mockup with lights, day or night, to keep or share. */
export function PictureSheet({ display, view, photoUrl, night: startNight, nightLevel, onClose }: Props) {
  const [opts, setOpts] = useState<PictureOptions>({ night: startNight, level: nightLevel, items: false, cables: false });
  const [pic, setPic] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const name = `${fileSlug(display.title)}-${fileSlug(view.name)}${opts.night ? '-night' : ''}.jpg`;

  useEffect(() => {
    if (!photoUrl) return;
    let live = true;
    setBusy(true);
    setError('');
    renderPicture(display, view, photoUrl, opts)
      .then((blob) => {
        if (!live) return;
        const url = URL.createObjectURL(blob);
        setPic((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return { url, blob };
        });
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [display, view, photoUrl, opts]);
  useEffect(() => () => setPic((old) => (old && URL.revokeObjectURL(old.url), null)), []);

  const file = useMemo(() => (pic ? new File([pic.blob], name, { type: 'image/jpeg' }) : undefined), [pic, name]);
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  return (
    <Sheet title="Save picture" onClose={onClose} className="picture-sheet">
      <div className="picture-preview">
        {pic ? <img src={pic.url} alt={`Preview: ${view.name} with the lights drawn on`} className={busy ? 'busy' : ''} /> : <div className="picture-wait">{photoUrl ? 'Making the picture…' : 'Loading photo…'}</div>}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="picture-opts">
        <div className="seg" role="group" aria-label="Look">
          <button type="button" className={!opts.night ? 'on' : ''} aria-pressed={!opts.night} onClick={() => setOpts((o) => ({ ...o, night: false }))}>
            ☀️ Day
          </button>
          <button type="button" className={opts.night ? 'on' : ''} aria-pressed={opts.night} onClick={() => setOpts((o) => ({ ...o, night: true, ties: false }))}>
            🌙 Night
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={opts.items} onChange={(e) => setOpts((o) => ({ ...o, items: e.target.checked }))} />
          Show items and labels
        </label>
        <label className="check">
          <input type="checkbox" checked={opts.cables} onChange={(e) => setOpts((o) => ({ ...o, cables: e.target.checked }))} />
          Show cords
        </label>
        {!opts.night && (display.marks?.colors || display.marks?.stories) && (
          <label className="check">
            <input type="checkbox" checked={!!opts.ties} onChange={e => setOpts({...opts, ties:e.target.checked})} />
            Installer zip-tie guide
          </label>
        )}
      </div>
      <p className="muted small">
        <b>Lights only:</b> a picture for family. <b>Add items, labels and cords</b> for whoever helps install.
      </p>
      <div className="row confirm-row">
        {canShare && (
          <button type="button" disabled={busy || !file} onClick={() => file && void navigator.share({ files: [file], title: display.title }).catch(() => {})}>
            Share…
          </button>
        )}
        <button type="button" className="primary" disabled={busy || !pic} onClick={() => pic && downloadBlob(pic.blob, name)}>
          Save picture
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Drawn icons for the presets (D98), instead of emoji: the same on every phone and computer,
 * one line weight, and coloured like the plan's cards (power blue, C9s and stakes amber, minis
 * teal, bushes and trees green, props pink). Your own presets keep the emoji you chose for them.
 */
import type { ReactNode } from 'react';
import { iconFor } from '../presets/custom';
import type { Preset } from '../presets/presets';

const POWER = '#2563eb';
const AMBER = '#d97706';
const TEAL = '#0d9488';
const GREEN = '#16a34a';
const PINK = '#db2777';
const RED = '#dc2626';
const SLATE = '#64748b';

/** A soft fill in a family's colour. */
const soft = (c: string) => ({ fill: c, fillOpacity: 0.18 });

type Key =
  | 'outlet' | 'smartplug' | 'smartplug2' | 'timer' | 'cord' | 'multi' | 'spt' | 'sptwhite' | 'split3' | 'split4' | 'strip' | 'stake' | 'psu' | 'controller' | 'tote'
  | 'c9' | 'c9stringer' | 'mini' | 'icicle' | 'net' | 'column' | 'bushmini' | 'pixel' | 'megatree' | 'tree' | 'wreath' | 'pathway' | 'yardart' | 'inflatable'
  | 'prop' | 'spot' | 'projector' | 'media' | 'speaker' | 'fan' | 'fog' | 'other';

const bulb = (x: number, y: number, s: number, c = AMBER) => (
  <path key={`${x},${y}`} d={`M${x} ${y - 3.2 * s}c${-1.5 * s} ${1.9 * s} ${-2.3 * s} ${3.2 * s} ${-2.3 * s} ${4.5 * s}a${2.3 * s} ${2.3 * s} 0 0 0 ${4.6 * s} 0c0 ${-1.3 * s} ${-0.8 * s} ${-2.6 * s} ${-2.3 * s} ${-4.5 * s}z`} fill={c} stroke="none" />
);

const ICONS: Record<Key, ReactNode> = {
  outlet: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="4" {...soft(POWER)} />
      <path d="M9.5 8v4M14.5 8v4" strokeWidth="2.2" />
      <path d="M10.6 17a1.4 1.4 0 0 1 2.8 0z" fill="currentColor" stroke="none" />
    </>
  ),
  smartplug: (
    <>
      <rect x="5" y="9" width="14" height="12" rx="3.5" {...soft(POWER)} />
      <path d="M10 14v2.5M14 14v2.5" />
      <path d="M8.5 5.6a5 5 0 0 1 7 0M10.3 7.4a2.4 2.4 0 0 1 3.4 0" stroke={POWER} />
    </>
  ),
  smartplug2: (
    <>
      <rect x="3" y="9" width="18" height="12" rx="3.5" {...soft(POWER)} />
      <path d="M7 14v2.5M10 14v2.5M14 14v2.5M17 14v2.5" />
      <path d="M8.5 5.6a5 5 0 0 1 7 0M10.3 7.4a2.4 2.4 0 0 1 3.4 0" stroke={POWER} />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.5" r="7.5" {...soft(POWER)} />
      <path d="M12 9.5v4l2.8 1.8M10 3h4M12 3v2.5" />
    </>
  ),
  cord: (
    <>
      <path d="M3 17c0-5 2.5-8 5.5-8S13 11 13 14.5" />
      <rect x="13" y="13" width="5" height="6" rx="1.3" {...soft(POWER)} />
      <path d="M18 14.6h3M18 17.4h3" />
    </>
  ),
  multi: (
    <>
      <path d="M2 18c2 0 2.5-3 4-3" />
      <rect x="6" y="11" width="16" height="7" rx="3" {...soft(POWER)} />
      <path d="M10 13.5v2M14 13.5v2M18 13.5v2" />
    </>
  ),
  spt: (
    <>
      <path d="M2 10.5h20M2 13.5h20" stroke={GREEN} />
      <rect x="9.5" y="7.5" width="5" height="9" rx="1.5" {...soft(GREEN)} />
      <path d="M11 10.5v3M13 10.5v3" />
    </>
  ),
  sptwhite: (
    <>
      <path d="M2 10.5h20M2 13.5h20" stroke={SLATE} />
      <rect x="9.5" y="7.5" width="5" height="9" rx="1.5" fill="#fff" />
      <path d="M11 10.5v3M13 10.5v3" />
    </>
  ),
  split3: (
    <>
      <path d="M2 12h5" />
      <rect x="7" y="8" width="6" height="8" rx="2" {...soft(POWER)} />
      <path d="M13 12h5M13 10.5 17 6h1M13 13.5l4 4.5h1" />
      <circle cx="20" cy="6" r="1.6" />
      <circle cx="20" cy="12" r="1.6" />
      <circle cx="20" cy="18" r="1.6" />
    </>
  ),
  split4: (
    <>
      <path d="M2 12h5" />
      <rect x="7" y="7" width="6" height="10" rx="2" {...soft(POWER)} />
      <path d="M13 9.5 17 4.5h1M13 11l4.5-1.5M13 13l4.5 1.5M13 14.5l4 5h1" />
      <circle cx="20" cy="4.5" r="1.5" />
      <circle cx="20" cy="9.5" r="1.5" />
      <circle cx="20" cy="14.5" r="1.5" />
      <circle cx="20" cy="19.5" r="1.5" />
    </>
  ),
  strip: (
    <>
      <rect x="2" y="9" width="20" height="7" rx="2" {...soft(POWER)} />
      <path d="M6 11.5v2M9.5 11.5v2M13 11.5v2M16.5 11.5v2" />
      <rect x="18.6" y="11" width="1.8" height="3" rx=".6" fill={RED} stroke="none" />
    </>
  ),
  stake: (
    <>
      <rect x="6" y="4" width="12" height="8" rx="2.5" {...soft(POWER)} />
      <path d="M9.5 7v2M12 7v2M14.5 7v2M10.5 12 12 21l1.5-9" />
      <path d="M4 21h16" stroke={GREEN} />
    </>
  ),
  psu: (
    <>
      <rect x="3" y="7" width="18" height="11" rx="2.5" {...soft(POWER)} />
      <path d="m13 9-3 4h4l-3 4" stroke={AMBER} />
    </>
  ),
  controller: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" {...soft(POWER)} />
      <rect x="9" y="9" width="6" height="6" rx="1" />
      <path d="M6 9v1M6 12v1M6 15v0M18 9v1M18 12v1" />
      <path d="M6 16h0" />
    </>
  ),
  tote: (
    <>
      <rect x="3" y="6" width="18" height="4" rx="1.2" {...soft(POWER)} />
      <path d="M4.5 10l1 10h13l1-10" />
      <path d="M9.5 14h5" />
    </>
  ),

  c9: (
    <>
      <path d="M12 2.5c-2.9 3.5-4.4 6.2-4.4 8.6a4.4 4.4 0 0 0 8.8 0c0-2.4-1.5-5.1-4.4-8.6z" fill={AMBER} fillOpacity="0.9" />
      <path d="M9.6 16.2h4.8v3.2a1.6 1.6 0 0 1-1.6 1.6h-1.6a1.6 1.6 0 0 1-1.6-1.6z" />
      <path d="M9.6 18h4.8" />
    </>
  ),
  c9stringer: (
    <>
      <path d="M2 19h20" stroke={GREEN} />
      {[5, 12, 19].map((x) => (
        <g key={x}>
          {bulb(x, 11, 1.05)}
          <path d={`M${x - 1.4} 14.6h2.8V19h-2.8z`} />
        </g>
      ))}
    </>
  ),
  mini: (
    <>
      <path d="M2 8c4 7 7 7 10 1s6-6 10 1" stroke={SLATE} />
      {[
        [4.6, 11.4],
        [8.7, 13.4],
        [13.2, 7],
        [17.4, 6],
        [21, 8.6],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y! + 2} r="1.7" fill={TEAL} stroke="none" />
      ))}
    </>
  ),
  icicle: (
    <>
      <path d="M2 5h20" stroke={SLATE} />
      <path d="M5 5v7M9 5v11M13 5v6M17 5v10M20.5 5v6" stroke={TEAL} strokeDasharray="0.1 3" strokeWidth="2.6" />
    </>
  ),
  net: (
    <>
      <path d="M3 20c0-6 4-10 9-10s9 4 9 10z" {...soft(GREEN)} />
      <path d="M6 15.5l4.5 4.5M8.5 12l8 8M13 10.5l7 7M18 15.5l-4.5 4.5M15.5 12l-8 8M11 10.5l-7 7" stroke={GREEN} strokeWidth="1" />
      <path d="M3 20h18" />
    </>
  ),
  column: (
    <>
      <path d="M7 3h10M7 21h10" />
      <rect x="9" y="3" width="6" height="18" {...soft(SLATE)} />
      <path d="m9 6 6 3M9 10l6 3M9 14l6 3M9 18l6 3" stroke={TEAL} strokeWidth="2" />
    </>
  ),
  bushmini: (
    <>
      <path d="M3 20c-.5-4 2-7 5-7 .5-3 3-5 5.5-4.5 3 .5 4.5 3 4.2 5 2.3.6 3.8 3 3.3 6.5z" {...soft(GREEN)} stroke={GREEN} />
      {[
        [7, 16],
        [11, 13],
        [14.5, 16.5],
        [17.5, 14.5],
        [10, 18],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" fill={TEAL} stroke="none" />
      ))}
    </>
  ),
  pixel: (
    <>
      <path d="M12 3 5 20h14z" {...soft(SLATE)} />
      {[
        [12, 8, RED],
        [10, 12, AMBER],
        [14, 12, GREEN],
        [8.5, 16, TEAL],
        [12, 16, POWER],
        [15.5, 16, PINK],
      ].map(([x, y, c]) => (
        <circle key={`${x}${y}`} cx={x as number} cy={y as number} r="1.3" fill={c as string} stroke="none" />
      ))}
    </>
  ),
  megatree: (
    <>
      <path d="M12 5 4 20M12 5l-3 15M12 5v15M12 5l3 15M12 5l8 15" stroke={GREEN} strokeWidth="1.4" />
      <ellipse cx="12" cy="20" rx="8" ry="1.5" />
      <path d="m12 1.5.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2L9.1 3.6l2-.3z" fill={AMBER} stroke="none" />
    </>
  ),
  tree: (
    <>
      <path d="M12 3 7 9.5h2.5L6 14.5h3L5 19.5h14l-4-5h3l-3.5-5H17z" {...soft(GREEN)} stroke={GREEN} />
      <path d="M12 19.5V22" />
      <circle cx="10" cy="13" r="1" fill={AMBER} stroke="none" />
      <circle cx="14" cy="16.5" r="1" fill={RED} stroke="none" />
    </>
  ),
  wreath: (
    <>
      <circle cx="12" cy="11" r="7" stroke={GREEN} strokeWidth="3.6" />
      <path d="M12 17.5 9 21M12 17.5l3 3.5" stroke={RED} />
      <path d="M12 17.5c-2.2-1.6-3.6-1.4-3.6 0s1.4 1.6 3.6 0c2.2 1.6 3.6 1.4 3.6 0s-1.4-1.6-3.6 0z" fill={RED} stroke={RED} strokeWidth="1" />
    </>
  ),
  pathway: (
    <>
      <path d="M9.5 20V8.5a3.5 3.5 0 0 1 7 0V10" strokeWidth="4.6" stroke="currentColor" />
      <path d="M9.5 20V8.5a3.5 3.5 0 0 1 7 0V10" strokeWidth="2.6" stroke="#fff" strokeLinecap="butt" />
      <path d="M9.5 20V8.5a3.5 3.5 0 0 1 7 0V10" strokeWidth="2.6" stroke={RED} strokeLinecap="butt" strokeDasharray="1.8 1.8" />
      <path d="M4 21h16" stroke={GREEN} />
    </>
  ),
  yardart: (
    <>
      <path d="M7 12.5h8.5c1.5 0 2-1 2-2.5V8.5l2 .5V7l-2-1-1 1.5v2.5H7.5c-1.5 0-2.5 1-2.5 2.5" {...soft(PINK)} />
      <path d="M7.5 12.5 7 19M10 12.5V19M13.5 12.5V19M15.5 12.5l.5 6.5" />
      <path d="M17 6.2 15.5 3M17 6.2l2-2.7M16 4.6l-1.6.4M18.2 4.6l1.6.2" stroke={AMBER} strokeWidth="1.4" />
    </>
  ),
  inflatable: (
    <>
      <circle cx="12" cy="15.5" r="5.5" {...soft(PINK)} />
      <circle cx="12" cy="7.5" r="3.5" {...soft(PINK)} />
      <path d="M8 4.2h8M9.5 4.2V1.8h5v2.4" />
      <path d="m12 8 1.6.6" stroke={AMBER} />
    </>
  ),
  prop: (
    <>
      <path d="M12 7c-2-1.5-7-1-7 6s5 8 7 6.5c2 1.5 7 1 7-6.5s-5-7.5-7-6z" fill={AMBER} fillOpacity="0.35" stroke={AMBER} />
      <path d="M12 7c-1.2 2.5-1.2 9.5 0 12.5" stroke={AMBER} strokeWidth="1.2" />
      <path d="M12 7c0-2 1-3.5 2.5-4" stroke={GREEN} />
    </>
  ),
  spot: (
    <>
      <path d="m4 17 5-5 3.5 3.5-5 5z" {...soft(SLATE)} />
      <path d="M8 20.5 6.5 22" />
      <path d="m12.5 11 6.5-6.5M14 14l7-3M11 10l2.5-7" stroke={AMBER} strokeDasharray="2 2" />
    </>
  ),
  projector: (
    <>
      <rect x="2" y="9" width="12" height="9" rx="2" {...soft(SLATE)} />
      <circle cx="9.5" cy="13.5" r="2.3" />
      <path d="M14 11.5 22 7M14 15.5l8 4.5" stroke={PINK} strokeDasharray="2 1.6" />
    </>
  ),
  media: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" {...soft(SLATE)} />
      <path d="M9 21h6M12 17v4" />
      <path d="m10.5 8.8 4 2.2-4 2.2z" fill="currentColor" stroke="none" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" {...soft(SLATE)} />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" stroke={POWER} />
    </>
  ),
  fan: (
    <>
      <circle cx="12" cy="12" r="9" stroke={SLATE} />
      <path d="M12 12c0-3 .5-6 2.5-6s2 3-2.5 6zM12 12c2.6 1.5 5.2 3.2 4.2 5s-3.6.4-4.2-5zM12 12c-2.6 1.5-5.4 1.7-5.8-.4S8.7 9 12 12z" {...soft(TEAL)} stroke={TEAL} />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  fog: (
    <>
      <path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h8" stroke={SLATE} />
    </>
  ),
  other: <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill={AMBER} fillOpacity="0.3" stroke={AMBER} />,
};

/** Built-in emoji for each kind (the presets'), so a preset of yours that kept the default gets the drawing. */
function keyFor(p: Pick<Preset, 'id' | 'kind' | 'subtype' | 'category' | 'label' | 'custom' | 'icon'>): Key | undefined {
  if (!p.custom && !p.id.startsWith('like:') && p.id in ICONS) return p.id as Key;
  // Your own preset with an emoji you chose: keep it.
  if (p.custom && !p.id.startsWith('like:') && p.icon !== iconFor(p)) return undefined;
  switch (p.kind) {
    case 'outlet':
      return 'outlet';
    case 'smartplug':
      return p.subtype === 'timer' ? 'timer' : 'smartplug';
    case 'cord':
      return p.subtype === 'spt' ? 'spt' : p.subtype === 'multi-outlet' ? 'multi' : 'cord';
    case 'splitter':
      return p.subtype === 'strip' ? 'strip' : p.subtype === 'stake' ? 'stake' : 'split3';
    case 'controller':
      return p.subtype === 'power-supply' ? 'psu' : 'controller';
    case 'enclosure':
      return 'tote';
    case 'load':
      break;
    default:
      return undefined;
  }
  const label = p.label.toLowerCase();
  if (/\bnet\b/.test(label)) return 'net';
  if (/\b(column|pillar|post)s?\b/.test(label)) return 'column';
  if (/\bmega ?tree\b/.test(label)) return 'megatree';
  if (/\bbush|shrub|hedge/.test(label)) return 'bushmini';
  if (/stringer/.test(label)) return 'c9stringer';
  switch (p.category) {
    case 'c9':
      return 'c9';
    case 'mini':
      return 'mini';
    case 'icicle':
      return 'icicle';
    case 'pixel':
      return 'pixel';
    case 'tree':
      return 'tree';
    case 'wreath':
      return 'wreath';
    case 'pathway':
      return 'pathway';
    case 'yard-art':
      return 'yardart';
    case 'inflatable':
      return 'inflatable';
    case 'prop':
      return 'prop';
    case 'spotlight':
      return 'spot';
    case 'projector':
      return 'projector';
    case 'media':
      return 'media';
    case 'speaker':
      return 'speaker';
    case 'fan':
      return 'fan';
    case 'fog':
      return 'fog';
    default:
      return 'other';
  }
}

/** The preset's drawn icon, or its emoji when it is one of yours with an emoji you chose. */
export function PresetIcon({ preset, size = 28 }: { preset: Pick<Preset, 'id' | 'kind' | 'subtype' | 'category' | 'label' | 'custom' | 'icon'>; size?: number }) {
  const key = keyFor(preset);
  if (!key) return <>{preset.icon}</>;
  return (
    <svg className="preset-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[key]}
    </svg>
  );
}

/** Every drawn icon, for the preview page and tests. */
export const ICON_KEYS = Object.keys(ICONS) as Key[];

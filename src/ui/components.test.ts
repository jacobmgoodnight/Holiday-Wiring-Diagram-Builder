/**
 * Extracted components, rendered to markup (no browser needed): the photo's light tags agree with
 * the recorded measurements of the saved project (D80), the exported picture shows what was asked
 * for, the Measure banner, the notices and the ⋯ menu behave as before, and the load check says
 * where each number came from (D82).
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseBackup } from '../export/backup';
import { LOAD_DISCLAIMER } from '../loads/loads';
import type { Display, PhotoView } from '../model/types';
import { buildDisplay } from '../outline/build';
import { type DisplayBackend, setBackend } from '../store/backend';
import { docFromStored } from '../store/doc';
import { runStyle, wiringLines } from '../photo/geometry';
import { Lights, Marker } from '../photo/PhotoEditor';
import { MeasureBanner } from '../photo/MeasureBanner';
import { MockupSvg } from '../photo/Picture';
import { PhotoNodeActions } from '../photo/PhotoNodeActions';
import { AppMenu, type AppMenuProps } from './AppMenu';
import { LoadSheet } from './LoadSheet';
import { NodePanel } from './NodePanel';
import { Notices, pickNotice } from './Notices';

const root = new URL('../../fixtures/', import.meta.url);
const saved = parseBackup(readFileSync(new URL('saved-project-2026.backup.json', root), 'utf8')).displays[0];
const golden = JSON.parse(readFileSync(new URL('saved-project-2026.golden.json', root), 'utf8')) as {
  views: { id: string; items: { id: string; kind: string; ft: number | null; bulbs: number | null; area: [number, number] | null }[] }[];
};
const display: Display = docFromStored(saved).result.display;
const front = display.views!.find((v) => v.id === 'v-front')!;
const side = display.views!.find((v) => v.id === 'v-side')!;
const noop = () => {};
const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const count = (s: string, needle: string) => s.split(needle).length - 1;

describe('light tags on the photo', () => {
  for (const view of [front, side]) {
    for (const item of golden.views.find((v) => v.id === view.id)!.items) {
      if (item.kind === 'point') continue;
      it(`${view.id} ${item.id}: the tag shows the recorded length and bulbs (or bush size)`, () => {
        const node = display.nodes[item.id]!;
        const placement = node.placements![view.id]!;
        const svg = render(h('svg', null, h(Lights, { node, placement, view, u: 1, ub: 1, night: false, grad: () => 'bc0' })));
        const expected =
          item.kind === 'area'
            ? `${item.id} · ~${Math.round(item.area![0])}×${Math.round(item.area![1])} ft`
            : `${item.id} · ~${Math.round(item.ft!)} ft${runStyle(node) !== 'plain' ? ` · ${item.bulbs} bulbs` : ''}`;
        expect(svg).toContain(`>${expected}<`);
      });
    }
  }

  it('an unmeasured photo shows just the ID', () => {
    const bare: PhotoView = { ...front, feetPerPx: undefined, yard: undefined, measures: undefined };
    const node = display.nodes.L01!;
    const svg = render(h('svg', null, h(Lights, { node, placement: node.placements!['v-front']!, view: bare, u: 1, ub: 1, night: false, grad: () => 'bc0' })));
    expect(svg).toContain('>L01<');
    expect(svg).not.toContain(' ft');
  });

  it('a marker shows its ID, and a tick once it is up', () => {
    const node = { ...display.nodes.O01!, status: 'installed' as const };
    const svg = render(h('svg', null, h(Marker, { node, at: [10, 10], r: 17, u: 1, selected: false, target: false, dim: false, onDown: noop, onMove: noop, onUp: noop })));
    expect(svg).toContain('aria-label="O01 ');
    expect(svg).toContain('>O01<');
    expect(svg).toContain('aria-label="installed"');
  });
});

describe('exported picture (MockupSvg)', () => {
  const picture = (opts: Partial<{ items: boolean; cables: boolean; night: boolean; numbers: Record<string, number> }>) =>
    render(h(MockupSvg, { display, view: front, night: false, items: false, cables: false, ...opts }));

  it('lights only by default: bulbs, no markers, labels hidden (D36)', () => {
    const svg = picture({});
    expect(count(svg, '<use')).toBeGreaterThan(50);
    expect(svg).not.toContain('on photo"');
    expect(svg).toContain('display="none"');
  });

  it('with items: a marker for each placed item', () => {
    const svg = picture({ items: true });
    for (const id of ['O01', 'S02', 'L03', 'L05']) expect(svg).toContain(`aria-label="${id} `);
  });

  it('with cables: one cable per wiring line on the photo', () => {
    const lines = wiringLines(display, front).length;
    expect(lines).toBeGreaterThan(0);
    const shadow = 'stroke="rgba(0,0,0,0.55)"';
    expect(count(picture({ cables: true }), shadow) - count(picture({}), shadow)).toBe(lines);
  });

  it('install sheet numbers: one badge per numbered item on the photo', () => {
    const svg = picture({ numbers: { O01: 1, L01: 2, NOPE: 3 } });
    expect(count(svg, 'fill="#1d4ed8"')).toBe(2);
  });
});

describe('Measure banner', () => {
  it('lists the measurements, whether they agree, and the yard scale', () => {
    const html = render(h(MeasureBanner, { view: front, onAddMeasure: noop, onRemoveMeasure: noop }));
    expect(html).toContain('Scale from');
    expect(count(html, 'aria-label="Remove measurement')).toBe(front.measures!.length);
    expect(html).toContain(' · yard');
    expect(html).toMatch(/They agree within|They differ by/);
    expect(html).toContain('The yard scale follows the depth');
    expect(html).not.toContain('That line is');
  });

  it('after both ends are tapped: the length form with sizes of things on the house', () => {
    const html = render(h(MeasureBanner, { view: front, line: [[0.1, 0.1], [0.4, 0.1]], onAddMeasure: noop, onRemoveMeasure: noop }));
    expect(html).toContain('That line is');
    // The size buttons: things on the house (the yard's show after "In the yard").
    expect(html).toContain('class="chip">Double garage door 16 ft<');
    expect(html).not.toContain('class="chip">Sidewalk square');
  });

  it('known lengths are offered when there are some', () => {
    const html = render(
      h(MeasureBanner, { view: front, line: [[0.1, 0.1], [0.4, 0.1]], onAddMeasure: noop, onRemoveMeasure: noop, knownLengths: [{ name: 'Garage eave', ft: 22 }] }),
    );
    expect(html).toContain('Garage eave 22 ft');
  });
});

describe('photo actions for the selected item', () => {
  it('offers the measured length, rounded', () => {
    const node = display.nodes.L01!;
    const html = render(
      h(PhotoNodeActions, {
        placement: node.placements!['v-front'],
        lengthFt: golden.views[0]!.items.find((i) => i.id === 'L01')!.ft!,
        drawn: true,
        canBush: true,
        canSplice: false,
        defaultArea: false,
        onPlace: noop,
        onDraw: noop,
        onSplice: noop,
        onSwapEnds: noop,
        onRemove: noop,
        onUseLength: noop,
        onFixShort: noop,
      }),
    );
    expect(html).toContain('Use ~49 ft as length');
    expect(html).toContain('Redraw on photo');
  });
});

describe('notices', () => {
  it('one at a time: update, then backup, then the iPhone tip', () => {
    expect(pickNotice({ update: true, backup: true, iosTip: true })).toBe('update');
    expect(pickNotice({ backup: true, iosTip: true })).toBe('backup');
    expect(pickNotice({ iosTip: true })).toBe('ios');
    expect(pickNotice({})).toBeUndefined();
    const props = { onReload: noop, onUpdateLater: noop, onBackup: noop, onBackupLater: noop, onIosDone: noop };
    const html = render(h(Notices, { ...props, backup: true, iosTip: true }));
    expect(html).toContain('Back up now');
    expect(html).not.toContain('Home Screen');
    expect(render(h(Notices, props))).toBe('');
  });
});

describe('⋯ menu', () => {
  const actions = Object.fromEntries(
    ['onRename', 'onCopy', 'onShopping', 'onGear', 'onLoadCheck', 'onSync', 'onInstallSheet', 'onLabels', 'onDiagramPrint', 'onRestore', 'onChanges', 'onBackup', 'onImportBackup', 'onExportExcel', 'onImportExcel', 'onExportCsv', 'onExportDevices', 'onEditText', 'onDelete'].map((k) => [k, noop]),
  ) as unknown as Omit<AppMenuProps, 'canSave'>;

  it('everything that changes saved plans is off when they cannot be saved', () => {
    const html = render(h(AppMenu, { ...actions, canSave: false }));
    for (const label of ['Copy for next year…', 'Restore points…', 'Back up all displays (JSON)', 'Import a backup…', 'Import from Excel…', 'Delete this display'])
      expect(html).toMatch(new RegExp(`disabled=""[^>]*>${label.replace(/[()]/g, '\\$&')}<`));
    expect(html).toMatch(/role="menuitem">Shopping list…</);
  });

  it('optional items show only when turned on', () => {
    const off = render(h(AppMenu, { ...actions, canSave: true }));
    expect(off).not.toContain('Load check…');
    expect(off).not.toContain('Your gear across plans…');
    expect(off).not.toContain('Changes since last year…');
    const on = render(h(AppMenu, { ...actions, canSave: true, loads: true, gear: true, sync: true, copiedFrom: true }));
    for (const label of ['Load check…', 'Your gear across plans…', 'Sync with other devices…', 'Changes since last year…']) expect(on).toContain(label);
  });
});

describe('load check says where each number came from (D82)', () => {
  const d = buildDisplay('O01 Porch @15A\n  Inflatable ~150W\n  Spotlight 30W\n  C01 cord 50ft\n    Projector\n', { id: 't' }).display;
  d.nodes.C01!.ratedAmps = 13;
  const html = render(h(LoadSheet, { display: d, onPick: noop, onClose: noop }));

  it('the disclaimer comes first, then where the numbers come from', () => {
    expect(html.indexOf(LOAD_DISCLAIMER.slice(0, 40))).toBeGreaterThan(-1);
    expect(html.indexOf(LOAD_DISCLAIMER.slice(0, 40))).toBeLessThan(html.indexOf('Where the numbers come from'));
    expect(html).toContain('Nothing here is measured or checked');
  });

  it('each circuit says how many watts were entered, estimated or not known', () => {
    expect(html).toContain('Watts: 1 entered, 1 estimated (~), 1 not known');
  });

  it('each rating says whether it is from the label or typical', () => {
    expect(html).toContain('rated 13.0 A (from its label)');
    d.nodes.C01!.ratedAmpsApprox = true;
    expect(render(h(LoadSheet, { display: d, onPick: noop, onClose: noop }))).toContain('rated ~13.0 A (typical; check its label)');
  });
});

describe('details panel', () => {
  setBackend({ features: { loads: true }, words: {} } as unknown as DisplayBackend);
  const panel = (patch: object) =>
    render(
      h(NodePanel, {
        node: { ...display.nodes.C01!, ...patch },
        below: 0,
        plugged: true,
        onPatch: noop,
        onKind: noop,
        onUnplug: noop,
        onDeleteBranch: noop,
        onSaveAsPreset: noop,
        onLook: noop,
        sameKindCount: 1,
        onLookAll: noop,
      }),
    );

  it('"Verified" is your own check, never an electrical inspection', () => {
    expect(panel({})).toMatch(/title="Verified: [^"]*not an electrical inspection\)"/);
  });

  it('watts and ratings say whether they are estimates', () => {
    expect(panel({ watts: undefined })).toContain('Watts (optional)');
    expect(panel({ watts: 40, wattsApprox: true })).toContain('Watts (~ estimate)');
    expect(panel({ watts: 40, wattsApprox: undefined })).toContain('Watts (as entered)');
    expect(panel({ watts: 40 })).toContain('Watts are an estimate (~)');
    expect(panel({ ratedAmps: 13, ratedAmpsApprox: true })).toContain('Rated amps (~ typical: check its label)');
    expect(panel({ ratedAmps: 13, ratedAmpsApprox: undefined })).toContain('Rated amps (from its label)');
    expect(panel({ ratedAmps: 13 })).toContain('Typical rating (~), not read off its label');
  });
});

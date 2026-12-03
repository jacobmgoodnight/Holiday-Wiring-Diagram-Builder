/**
 * Extracted components, rendered to markup (no browser needed): the photo's light tags agree with
 * the recorded measurements of the saved project (D80), the exported picture shows what was asked
 * for, the Measure banner, the notices and the ⋯ menu behave as before, and watts, amps and
 * breakers stay out of the standalone app.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { metaOf } from '../diagram/layout';
import { parseBackup } from '../export/backup';
import type { Display, DisplayNode, PhotoView } from '../model/types';
import { type DisplayBackend, setBackend } from '../store/backend';
import { docFromStored } from '../store/doc';
import { runStyle, wiringLines } from '../photo/geometry';
import { Lights, Marker } from '../photo/PhotoEditor';
import { MeasureBanner } from '../photo/MeasureBanner';
import { DrawBanner, type DrawBannerProps } from '../photo/DrawBanner';
import { EMPTY_TRACE, addEdge, startOnFemale, tapPoint } from '../photo/trace';
import { MockupSvg } from '../photo/Picture';
import { PhotoNodeActions } from '../photo/PhotoNodeActions';
import { AppMenu, type AppMenuProps } from './AppMenu';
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

describe('drawing banner', () => {
  const c9 = display.nodes.L01!;
  const base: DrawBannerProps = {
    drawing: { type: 'draw', nodeId: 'L01', name: 'L01 Roofline' },
    draftBase: c9,
    draftNode: c9,
    trace: EMPTY_TRACE,
    shapeMode: 'free',
    fan: false,
    suggestions: 0,
    freeRun: true,
    follow: false,
    suggest: false,
    reading: false,
    showStyle: false,
    onUndo: noop,
    onShape: noop,
    onDone: noop,
    onCancel: noop,
    onFollow: noop,
    onSuggest: noop,
    onToggleStyle: noop,
    onOpts: noop,
  };
  const banner = (p: Partial<DrawBannerProps>) => render(h(DrawBanner, { ...base, ...p }));
  const disabled = (html: string, label: string) => new RegExp(`<button[^>]*disabled=""[^>]*>${label}<`).test(html);

  it('before the first tap: where to start; nothing to undo or finish', () => {
    const html = banner({});
    expect(html).toContain('Tap along the house to draw <b>L01 Roofline</b>');
    expect(html).toContain('Start at the plug end, or on an open female to plug in there.');
    expect(disabled(html, 'Undo point')).toBe(true);
    expect(disabled(html, 'Done')).toBe(true);
    expect(html).toContain('aria-label="Shape"');
  });

  it('counts points (a suggested edge counts each corner) and allows Done from two', () => {
    const one = tapPoint(EMPTY_TRACE, [0.1, 0.4]);
    expect(banner({ trace: one })).toContain('1 point.');
    expect(disabled(banner({ trace: one }), 'Done')).toBe(true);
    const three = addEdge(one, [[0.3, 0.2], [0.5, 0.4]]);
    const html = banner({ trace: three, suggestions: 2 });
    expect(html).toContain('3 points.');
    expect(html).toContain('Or tap + on a dashed edge');
    expect(disabled(html, 'Done')).toBe(false);
  });

  it('says which female the new run plugs into when it starts on one', () => {
    const html = banner({ trace: startOnFemale(EMPTY_TRACE, [0.2, 0.4], { parent: 'L02', port: 'end' }) });
    expect(html).toMatch(/✓ Plugs into L02 /);
  });

  it('a bush has no shape choice; a mega tree says where to tap', () => {
    const bush = banner({ drawing: { type: 'draw', name: 'Net', area: true }, freeRun: false });
    expect(bush).toContain('Tap around the bush to outline');
    expect(bush).not.toContain('aria-label="Shape"');
    expect(bush).toContain('Start where it plugs in.');
    const tree = banner({ drawing: { type: 'draw', name: 'Mega tree', area: true }, fan: true, shapeKind: 'fan', freeRun: false });
    expect(tree).toContain('Tap the top of the tree, then the left and right of its base');
  });

  it('helpers: Suggest edges only while tapping along; "reading photo" while edges load', () => {
    expect(banner({ freeRun: false })).not.toContain('Suggest edges');
    expect(banner({ follow: true, reading: true })).toContain('Follow edges (reading photo…)');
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

describe('no watts, amps or breakers unless the load check is on', () => {
  const outlet: DisplayNode = { ...display.nodes.O01!, breakerAmps: 20, watts: undefined };
  const lights: DisplayNode = { ...display.nodes.L01!, watts: 48 };
  const panel = (node: DisplayNode, loads: boolean) => {
    setBackend({ features: { loads }, words: {} } as unknown as DisplayBackend);
    return render(
      h(NodePanel, {
        node,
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
  };

  it('the details panel leaves them out in the standalone app', () => {
    expect(panel(lights, false)).not.toContain('Watts');
    expect(panel(outlet, false)).not.toContain('Breaker');
    expect(panel({ ...display.nodes.C05!, ratedAmps: 13 }, false)).not.toContain('Rated amps');
  });

  it('a host with the load check still has them', () => {
    expect(panel(lights, true)).toContain('Watts (optional)');
    expect(panel(outlet, true)).toContain('Breaker');
  });

  it('diagram cards: the same, and the plan text keeps them either way', () => {
    expect(metaOf(outlet, false) ?? '').not.toContain('breaker');
    expect(metaOf(lights, false) ?? '').not.toContain(' W');
    expect(metaOf(outlet, true)).toContain('20 A breaker');
    expect(metaOf(lights, true)).toContain('48 W');
  });
});

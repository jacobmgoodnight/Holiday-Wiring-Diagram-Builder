import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addNode } from '../model/actions';
import type { Display } from '../model/types';
import { buildDisplay } from '../outline/build';
import { PRESETS } from '../presets/presets';
import { attentionCount, basisText, branchDraw, drawBasis, formatAmps, formatWatts, LOAD_DISCLAIMER, limitWattsFor, loadReport, ratingBasis, ratingText } from './loads';

const fixture = (name: string) => buildDisplay(readFileSync(new URL(`../../fixtures/${name}.outline.txt`, import.meta.url), 'utf8'), { id: name }).display;
const fromText = (text: string) => buildDisplay(text, { id: 't' }).display;
const idOf = (d: Display, label: string) => Object.values(d.nodes).find((n) => n.label === label)!.id;
const kinds = (d: Display) => loadReport(d).attention.map((a) => a.kind);
const itemsOf = (d: Display, kind: string) => loadReport(d).attention.find((a) => a.kind === kind)?.items.map((i) => i.text) ?? [];

describe('the 80% rule', () => {
  it('15 A → 12 A / 1,440 W; 20 A → 16 A / 1,920 W', () => {
    expect(limitWattsFor(15)).toBe(1440);
    expect(limitWattsFor(20)).toBe(1920);
    expect(formatWatts(1440)).toBe('1,440 W');
    expect(formatWatts(349.6, true)).toBe('~350 W');
    expect(formatAmps(12)).toBe('12.0 A');
  });

  it('the disclaimer says what this is, and is not', () => {
    expect(LOAD_DISCLAIMER).toMatch(/^Planning aid only, not an electrical inspection\./);
    expect(LOAD_DISCLAIMER).toMatch(/licensed electrician/);
  });
});

describe('Christmas 2026 fixture', () => {
  const d = fixture('christmas-2026');
  const report = loadReport(d);
  const circuit = (outletLabel: string) => report.circuits.find((c) => c.outletIds.includes(idOf(d, outletLabel)))!;

  it('rolls watts up to each outlet (line totals, as typed)', () => {
    // O01: 350 + 175 + 48 on the 4-way, 64 + 150 + 90 on the yard stake.
    expect(circuit('Front porch outlet')).toMatchObject({ watts: 877, breakerAmps: 15, breakerAssumed: false, limitWatts: 1440, over: false, approx: false, unknown: [] });
    expect(circuit('Front porch outlet').share).toBeCloseTo(877 / 1440, 5);
    expect(circuit('Front porch outlet').amps).toBeCloseTo(7.31, 2);
    // O02 on 20 A: the pixel power supply's 350 W stands for the pixel tree behind it.
    expect(circuit('Garage-side outlet')).toMatchObject({ watts: 350, breakerAmps: 20, limitWatts: 1920, unknown: [] });
    // O03 has no breaker set (15 A assumed) and one item with no watts.
    expect(circuit('Back porch outlet')).toMatchObject({ watts: 240, breakerAmps: 15, breakerAssumed: true, unknown: [idOf(d, 'Micca media player')] });
    expect(report.total).toMatchObject({ watts: 877 + 350 + 240 + 320, approx: false, unknown: [idOf(d, 'Micca media player'), idOf(d, 'Fire TV stick')] });
    // Every watt here was typed in (no ~): none is counted as an estimate.
    expect(report.total.estimated).toEqual([]);
    expect(report.total.entered.length).toBe(11);
  });

  it('needs attention: unplugged, watts not known, breakers not set; nothing over', () => {
    expect(kinds(d)).toEqual(['unplugged', 'unknown-watts', 'breaker-assumed']);
    expect(itemsOf(d, 'unplugged')).toEqual([expect.stringContaining('Dukane 8120WIA')]);
    expect(itemsOf(d, 'unknown-watts')).toEqual([
      expect.stringContaining('Micca media player'),
      expect.stringContaining('Fire TV stick'),
      expect.stringContaining('Dukane 8120WIA'),
    ]);
    // The pixel tree is behind a power supply with its watts: not missing.
    expect(itemsOf(d, 'unknown-watts').join()).not.toContain('Pixel tree');
    expect(itemsOf(d, 'breaker-assumed')).toEqual(['O03 Back porch outlet', 'O04 Living room outlet', 'O05 Upstairs window outlet']);
    expect(attentionCount(report)).toBe(4);
  });

  it('outlets sharing a circuit label are summed, on the smallest breaker listed', () => {
    const shared = structuredClone(d);
    shared.nodes[idOf(d, 'Front porch outlet')]!.circuit = 'Front';
    shared.nodes[idOf(d, 'Back porch outlet')]!.circuit = ' front ';
    const c = loadReport(shared).circuits.find((x) => x.shared)!;
    expect(c).toMatchObject({ name: 'Front', watts: 877 + 240, breakerAmps: 15, breakerAssumed: false, breakersDiffer: false });
    shared.nodes[idOf(d, 'Back porch outlet')]!.breakerAmps = 20;
    expect(loadReport(shared).circuits.find((x) => x.shared)).toMatchObject({ breakerAmps: 15, breakersDiffer: true });
    expect(kinds(shared)).toContain('breakers-differ');
  });

  it('over 80% of the breaker is a warning that says what to keep it under', () => {
    const more = addNode(d, { kind: 'load', label: 'Giant inflatable', watts: 600, wattsApprox: false }, { parent: idOf(d, 'Front porch outlet') }).display;
    const c = loadReport(more).circuits.find((x) => x.outletIds.includes(idOf(d, 'Front porch outlet')))!;
    expect(c).toMatchObject({ watts: 1477, over: true });
    expect(kinds(more)[0]).toBe('over-circuit');
    expect(itemsOf(more, 'over-circuit')).toEqual([
      'O01 Front porch outlet: 1,477 W on a 15 A breaker; keep it under 1,440 W. Move something to another circuit.',
    ]);
  });

  it('a 20 A circuit takes what a 15 A one cannot', () => {
    const more = addNode(d, { kind: 'load', label: 'Giant inflatable', watts: 1500, wattsApprox: false }, { parent: idOf(d, 'Garage-side outlet') }).display;
    expect(loadReport(more).circuits.find((x) => x.breakerAmps === 20)).toMatchObject({ watts: 1850, over: false });
  });
});

describe('Halloween 2026 fixture (no watts typed at all)', () => {
  const d = fixture('halloween-2026');
  const report = loadReport(d);

  it('totals are zero known watts, with every load listed as not known', () => {
    expect(report.total.watts).toBe(0);
    expect(report.circuits.every((c) => c.watts === 0 && c.breakerAssumed && !c.over)).toBe(true);
    const loads = Object.values(d.nodes).filter((n) => n.kind === 'load');
    expect(itemsOf(d, 'unknown-watts')).toHaveLength(loads.length);
  });

  it('lists signal-only items as not plugged in, and cords with no length', () => {
    expect(itemsOf(d, 'unplugged')).toEqual([
      expect.stringContaining('Micca 3.5mm AUX'),
      expect.stringContaining('Dukane 8120WIA'),
      expect.stringContaining('Dukane 8120WIA'),
    ]);
    expect(itemsOf(d, 'unknown-length')).toEqual([
      'C08 brown cord 3-socket end',
      'C09 short black cord',
      'C03 long green multi-outlet extension',
      'C05 long temporary rear-to-side cord',
    ]);
    expect(itemsOf(d, 'breaker-assumed')).toHaveLength(6);
  });
});

describe('estimates and ratings', () => {
  it('estimated watts stay estimates (~) in totals and are listed', () => {
    const d = fromText('O01 Porch @15A\n  Inflatable ~150W\n  Spotlight 30W\n');
    const r = loadReport(d);
    expect(r.circuits[0]).toMatchObject({ watts: 180, approx: true });
    expect(itemsOf(d, 'estimated')).toEqual([expect.stringMatching(/Inflatable: ~150 W$/)]);
  });

  it('amps are used when watts are not typed', () => {
    const d = fromText('O01 Porch @15A\n  Blower 2A\n');
    expect(loadReport(d).circuits[0]!.watts).toBe(240);
  });

  it('preset ratings are typical (~): over one is a warning that says to check the label', () => {
    let d = fromText('O01 Porch @20A\n');
    const cordPreset = PRESETS.find((p) => p.id === 'cord')!;
    const r1 = addNode(d, cordPreset, { parent: 'O01' });
    const cordId = r1.nodeId!;
    d = r1.display;
    expect(d.nodes[cordId]).toMatchObject({ ratedAmps: 13, ratedAmpsApprox: true });
    d = addNode(d, { kind: 'load', label: 'Mega tree', watts: 1700, wattsApprox: false }, { parent: cordId }).display;
    const r = loadReport(d);
    expect(r.ratings).toEqual([expect.objectContaining({ id: cordId, ratedAmps: 13, ratedApprox: true, over: true })]);
    expect(itemsOf(d, 'over-rating')).toEqual([`${cordId} Extension cord: 14.2 A through it, rated ~13.0 A (typical; check its label).`]);
    expect(itemsOf(d, 'estimated')).toEqual([`${cordId} Extension cord: rated ~13.0 A (typical; check its label)`]);
    // 1,700 W is fine for a 20 A circuit (1,920 W), but not for that cord.
    expect(r.circuits[0]!.over).toBe(false);
  });

  it('a rating typed from the label is exact; under it is fine', () => {
    const d = fromText('O01 Porch\n  C01 cord 50ft\n    Spotlight 100W\n');
    d.nodes.C01!.ratedAmps = 15;
    const r = loadReport(d);
    expect(r.ratings).toEqual([expect.objectContaining({ id: 'C01', ratedApprox: false, over: false })]);
    expect(r.ratings[0]!.amps).toBeCloseTo(0.83, 2);
  });

  it('ratings survive editing the outline text', () => {
    const d = fromText('O01 Porch\n  C01 cord 50ft\n');
    d.nodes.C01!.ratedAmps = 15;
    const again = buildDisplay('O01 Porch\n  C01 green cord 50ft\n', { previous: { display: d, text: 'O01 Porch\n  C01 cord 50ft\n', lineNodeIds: ['O01', 'C01'] } }).display;
    expect(again.nodes.C01!.ratedAmps).toBe(15);
  });

  it('every total says how many watts were entered, estimated (~) or not known', () => {
    const d = fromText('O01 Porch @15A\n  Inflatable ~150W\n  Spotlight 30W\n  Projector\n  Blower ~2A\n');
    const c = loadReport(d).circuits[0]!;
    expect(c.entered.map((id) => d.nodes[id]!.label)).toEqual(['Spotlight']);
    expect(c.estimated.map((id) => d.nodes[id]!.label)).toEqual(['Inflatable', 'Blower']);
    expect(c.unknown.map((id) => d.nodes[id]!.label)).toEqual(['Projector']);
    expect(basisText(c)).toBe('1 entered, 2 estimated (~), 1 not known');
    expect(drawBasis({ watts: 150, wattsApprox: true })).toBe('estimate');
    expect(drawBasis({ watts: 30 })).toBe('entered');
    expect(drawBasis({ amps: 2, ampsApprox: true })).toBe('estimate');
    expect(drawBasis({})).toBeUndefined();
  });

  it('a rating says whether it is from the label or typical for its kind', () => {
    const d = fromText('O01 Porch\n  C01 cord 50ft\n    Spotlight 100W\n  C02 cord 25ft\n');
    d.nodes.C01!.ratedAmps = 15;
    d.nodes.C02!.ratedAmps = 13;
    d.nodes.C02!.ratedAmpsApprox = true;
    const r = loadReport(d);
    expect(r.ratings.map((x) => [x.id, x.ratingBasis])).toEqual([
      ['C01', 'label'],
      ['C02', 'typical'],
    ]);
    expect(ratingText(r.ratings[0]!)).toBe('rated 15.0 A (from its label)');
    expect(ratingText(r.ratings[1]!)).toBe('rated ~13.0 A (typical; check its label)');
    expect(ratingBasis({})).toBeUndefined();
  });

  it('a power loop is counted once, not forever', () => {
    const d = fromText('O01 Porch\n  S01 splitter\n    Light 10W\n');
    d.links.push({ id: 'loop', kind: 'power', from: 'S01', to: 'O01', seq: 9 });
    expect(branchDraw(d, 'O01').watts).toBe(10);
  });
});

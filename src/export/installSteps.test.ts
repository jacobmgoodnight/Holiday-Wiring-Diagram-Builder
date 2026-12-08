import { describe, expect, it } from 'vitest';
import { updateNode } from '../model/actions';
import type { PhotoView } from '../model/types';
import { buildDisplay } from '../outline/build';
import { addView, setPlacement } from '../photo/actions';
import { installSteps, takedownSteps } from './installSteps';

const text = `# Test
O01 Porch outlet @20A GFCI
  C01 green cord 40ft
    L01 C9 roofline run
      end: L02 C9 garage run
  C02 SPT-1 zip cord
    tap2: Wreath
  S01 3-way splitter
    2: Spotlight
L05 Inflatable
`;

describe('install steps', () => {
  it('reads the plug-in order outlet by outlet, in words', () => {
    let d = buildDisplay(text, { id: 't' }).display;
    d = updateNode(d, 'O01', { location: 'Front porch' }).display;
    d = updateNode(d, 'C02', { outputs: 3 }).display;
    d = updateNode(d, 'L01', { outputs: 1 }).display;
    expect(installSteps(d).map((s) => `${s.n}. ${s.text}`)).toEqual([
      '1. Start at Porch outlet (O01, Front porch, GFCI).',
      '2. Plug green cord 40 ft (C01) into Porch outlet (O01).',
      '3. Plug C9 roofline run (L01) into green cord (C01).',
      '4. Plug C9 garage run (L02) into the end of C9 roofline run (L01).',
      '5. Plug SPT-1 zip cord (C02) into Porch outlet (O01).',
      '6. Plug Wreath (L06) into tap 2 of SPT-1 zip cord (C02).',
      '7. Plug 3-way splitter (S01) into Porch outlet (O01).',
      '8. Plug Spotlight (L07) into socket 2 of 3-way splitter (S01).',
      '9. Put up Inflatable (L05): not plugged in yet in the plan.',
    ]);
  });

  it('says where each step sits in the tree: depth, what it plugs into, which socket (D91)', () => {
    let d = buildDisplay(text, { id: 't' }).display;
    d = updateNode(d, 'C02', { outputs: 3 }).display;
    d = updateNode(d, 'L01', { outputs: 1 }).display;
    expect(installSteps(d).map((s) => [s.id, s.name, s.depth, s.parentId, s.port, !!s.loose])).toEqual([
      ['O01', 'Porch outlet', 0, undefined, undefined, false],
      ['C01', 'green cord 40 ft', 1, 'O01', undefined, false],
      ['L01', 'C9 roofline run', 2, 'C01', undefined, false],
      ['L02', 'C9 garage run', 3, 'L01', 'end', false],
      ['C02', 'SPT-1 zip cord', 1, 'O01', undefined, false],
      ['L06', 'Wreath', 2, 'C02', 'tap 2', false],
      ['S01', '3-way splitter', 1, 'O01', undefined, false],
      ['L07', 'Spotlight', 2, 'S01', 'socket 2', false],
      ['L05', 'Inflatable', 0, undefined, undefined, true],
    ]);
  });

  it('something not plugged in yet comes last, with whatever plugs into it right after it', () => {
    const d = buildDisplay('O01 Porch outlet\n  L01 Wreath\nC01 green cord 25ft\n  L02 Bush lights\n', { id: 't' }).display;
    expect(installSteps(d).map((s) => [s.n, s.id, s.depth, s.group, !!s.loose, s.text])).toEqual([
      [1, 'O01', 0, 'O01', false, 'Start at Porch outlet (O01).'],
      [2, 'L01', 1, 'O01', false, 'Plug Wreath (L01) into Porch outlet (O01).'],
      [3, 'C01', 0, 'C01', true, 'Put up green cord 25 ft (C01): not plugged in yet in the plan.'],
      [4, 'L02', 1, 'C01', false, 'Plug Bush lights (L02) into green cord (C01).'],
    ]);
  });

  it('an item with no name is called by its code', () => {
    let d = buildDisplay('O01 Outlet\n  C01 Cord\n', { id: 't' }).display;
    d = updateNode(d, 'C01', { label: '' }).display;
    expect(installSteps(d).map((s) => s.text)).toEqual(['Start at Outlet (O01).', 'Plug C01 into Outlet (O01).']);
  });

  it('for one photo: what is on it and what feeds it, with the photo items marked', () => {
    const view: PhotoView = { id: 'v1', name: 'Front', photoId: 'p', width: 1000, height: 500 };
    let d = addView(buildDisplay(text, { id: 't' }).display, view).display;
    d = setPlacement(d, 'L02', 'v1', { kind: 'path', points: [[0.1, 0.2], [0.3, 0.2]] }).display;
    d = updateNode(d, 'C01', { status: 'installed' }).display;
    const steps = installSteps(d, { viewId: 'v1' });
    expect(steps.map((s) => [s.n, s.id, s.onPhoto, s.done])).toEqual([
      [1, 'O01', false, false],
      [2, 'C01', false, true],
      [3, 'L01', false, false],
      [4, 'L02', true, false],
    ]);
  });

  it('takes it down backwards, from the far end to the wall, with where each thing is stored', () => {
    let d = buildDisplay(text, { id: 't' }).display;
    d = updateNode(d, 'C02', { outputs: 3 }).display;
    d = updateNode(d, 'L01', { outputs: 1 }).display;
    d = updateNode(d, 'L02', { storage: 'Bin 3' }).display;
    d = updateNode(d, 'L07', { packed: true }).display;
    const steps = takedownSteps(d);
    expect(steps.map((s) => `${s.n}. ${s.text}`)).toEqual([
      '1. Take down Inflatable (L05).',
      '2. Unplug Spotlight (L07) from socket 2 of 3-way splitter (S01).',
      '3. Unplug 3-way splitter (S01) from Porch outlet (O01).',
      '4. Unplug Wreath (L06) from tap 2 of SPT-1 zip cord (C02).',
      '5. Unplug SPT-1 zip cord (C02) from Porch outlet (O01).',
      '6. Unplug C9 garage run (L02) from the end of C9 roofline run (L01). Store in Bin 3.',
      '7. Unplug C9 roofline run (L01) from green cord (C01).',
      '8. Unplug green cord 40 ft (C01) from Porch outlet (O01).',
    ]);
    expect(steps.filter((s) => s.done).map((s) => s.id)).toEqual(['L07']);
  });

  describe('zip ties on take-down (D50)', () => {
    const ties = `# Ties
O01 Garage outlet
  C01 green cord 25ft
    L01 C9 lower eave
      end: L02 C9 upper peak
O02 Porch outlet
  Spotlight
`;
    const base = () => {
      let d = buildDisplay(ties, { id: 't' }).display;
      d = updateNode(d, 'O01', { tieColor: 'red' }).display;
      d = updateNode(d, 'L01', { outputs: 1 }).display;
      d = updateNode(d, 'L02', { story: 2, storage: 'T-001' }).display;
      d = updateNode(d, 'L03', { story: 3 }).display;
      return d;
    };
    const steps = (marks?: { colors?: boolean; stories?: boolean }) => takedownSteps({ ...base(), marks }).map((s) => s.text);

    it('says nothing about ties when marks are off, exactly as before', () => {
      expect(steps()).toEqual([
        'Unplug Spotlight (L03, 3rd story) from Porch outlet (O02).',
        'Unplug C9 upper peak (L02, 2nd story) from the end of C9 lower eave (L01). Store in T-001.',
        'Unplug C9 lower eave (L01) from green cord (C01).',
        'Unplug green cord 25 ft (C01) from Garage outlet (O01).',
      ]);
      expect(steps({})).toEqual(steps());
    });

    it('colours only: one tie in the outlet colour; an outlet with no colour gets nothing', () => {
      expect(steps({ colors: true })).toEqual([
        'Unplug Spotlight (L03, 3rd story) from Porch outlet (O02).',
        'Unplug C9 upper peak (L02, 2nd story) from the end of C9 lower eave (L01). Add 1 red tie at the plug. Store in T-001.',
        'Unplug C9 lower eave (L01) from green cord (C01). Add 1 red tie at the plug.',
        'Unplug green cord 25 ft (C01) from Garage outlet (O01). Add 1 red tie at each end.',
      ]);
    });

    it('stories only: one tie per story, no colour', () => {
      expect(steps({ stories: true })).toEqual([
        'Unplug Spotlight (L03, 3rd story) from Porch outlet (O02). Add 3 ties at the plug.',
        'Unplug C9 upper peak (L02, 2nd story) from the end of C9 lower eave (L01). Add 2 ties at the plug. Store in T-001.',
        'Unplug C9 lower eave (L01) from green cord (C01). Add 1 tie at the plug.',
        'Unplug green cord 25 ft (C01) from Garage outlet (O01). Add 1 tie at each end.',
      ]);
    });

    it('both: the colour and the count, after the story and before the storage spot', () => {
      expect(steps({ colors: true, stories: true })).toEqual([
        'Unplug Spotlight (L03, 3rd story) from Porch outlet (O02). Add 3 ties at the plug.',
        'Unplug C9 upper peak (L02, 2nd story) from the end of C9 lower eave (L01). Add 2 red ties at the plug. Store in T-001.',
        'Unplug C9 lower eave (L01) from green cord (C01). Add 1 red tie at the plug.',
        'Unplug green cord 25 ft (C01) from Garage outlet (O01). Add 1 red tie at each end.',
      ]);
    });

    it('a cord up on the second story gets its ties at each end', () => {
      const d = updateNode({ ...base(), marks: { colors: true, stories: true } }, 'C01', { story: 2 }).display;
      expect(takedownSteps(d).find((s) => s.id === 'C01')?.text).toBe('Unplug green cord 25 ft (C01, 2nd story) from Garage outlet (O01). Add 2 red ties at each end.');
    });

    it('put-up steps do not change', () => {
      expect(installSteps({ ...base(), marks: { colors: true, stories: true } }).map((s) => s.text)).toEqual(installSteps(base()).map((s) => s.text));
    });
  });
});

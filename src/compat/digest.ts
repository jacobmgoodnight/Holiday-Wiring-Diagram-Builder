/**
 * What a saved project produces, in one plain object: the outline, every length, bulb count
 * and bush size measured on its photos, the cables between items, the shopping list, the
 * install steps, the diagram's layout and the load check. Pure.
 *
 * `fixtures/saved-project-2026.golden.json` is this digest of
 * `fixtures/saved-project-2026.backup.json`, recorded before the code was split into smaller
 * modules (PLAN.md, "Smaller modules"); `compat.test.ts` checks the app still produces exactly
 * it, so a refactor cannot quietly change a measurement, a cable or a saved project.
 *
 * It works from the lowest-level helpers (geometry, takeoff, layout) on purpose: it is the
 * reference the newer helpers are compared against.
 */
import { layoutDisplay } from '../diagram/layout';
import { displayToCsv } from '../export/csv';
import { installSteps, takedownSteps } from '../export/installSteps';
import { bulbTally, photoNote, takeoff, takeoffText } from '../export/takeoff';
import { loadReport } from '../loads/loads';
import type { Display } from '../model/types';
import { syncFromModel } from '../outline/sync';
import { areaSizeFt, bulbCount, runLengthFt, runSocketSpots, scaleOnFor, spacingInOf, wiringLines } from '../photo/geometry';

/** Rounded so the digest does not depend on the last bits of floating point. */
const r = (n: number | undefined) => (n === undefined ? null : Math.round(n * 1e6) / 1e6);

export interface ProjectDigest {
  text: string;
  views: {
    id: string;
    feetPerPx: number | null;
    yard: { ground: number | null; k: number | null; h: number | null; c: number | null } | null;
    items: { id: string; kind: string; on: string; ft: number | null; bulbs: number | null; area: [number, number] | null }[];
    females: { id: string; port: string; at: [number, number]; childId: string | null }[];
    cables: { child: string; parent: string; via: string[]; ft: number | null; short: { have: number; need: number; fix: number | null } | null }[];
    bulbs: ReturnType<typeof bulbTally>;
  }[];
  bulbs: ReturnType<typeof bulbTally>;
  notes: Record<string, string>;
  shopping: string;
  shoppingNew: string;
  csv: string;
  install: string[];
  takedown: string[];
  layout: { wide: [string, number, number][]; tall: [string, number, number][] };
  loads: { circuits: [string, number, boolean, number][]; attention: [string, string[]][] };
}

export function projectDigest(display: Display): ProjectDigest {
  const views = (display.views ?? []).map((view) => {
    const items: ProjectDigest['views'][number]['items'] = [];
    const females: ProjectDigest['views'][number]['females'] = [];
    for (const n of Object.values(display.nodes)) {
      const p = n.placements?.[view.id];
      if (!p) continue;
      const on = scaleOnFor(view, n, p);
      const ft = runLengthFt(p, view, n.smooth, on);
      const area = areaSizeFt(p, view, on);
      items.push({
        id: n.id,
        kind: p.kind,
        on,
        ft: r(ft),
        bulbs: ft === undefined ? null : bulbCount(ft, spacingInOf(n)),
        area: area ? [r(area.w)!, r(area.h)!] : null,
      });
      for (const s of runSocketSpots(display, n.id, view) ?? []) females.push({ id: n.id, port: s.port, at: [r(s.at[0])!, r(s.at[1])!], childId: s.childId ?? null });
    }
    const cables = wiringLines(display, view).map((l) => ({
      child: l.childId,
      parent: l.parentId,
      via: l.via,
      ft: r(l.lengthFt),
      short: l.short ? { have: l.short.have, need: l.short.need, fix: l.short.fix ?? null } : null,
    }));
    const yd = view.yard;
    return {
      id: view.id,
      feetPerPx: r(view.feetPerPx),
      yard: yd ? { ground: r(yd.ground), k: r(yd.k), h: r(yd.h), c: r(yd.c) } : null,
      items,
      females,
      cables,
      bulbs: bulbTally(display, view.id),
    };
  });
  const notes: Record<string, string> = {};
  for (const n of Object.values(display.nodes)) {
    const t = photoNote(display, n).text;
    if (t) notes[n.id] = t;
  }
  const at = (dir: 'wide' | 'tall') =>
    layoutDisplay(display, { direction: dir, note: (n) => photoNote(display, n).text }).nodes.map((n) => [n.id, r(n.x)!, r(n.y)!] as [string, number, number]);
  const report = loadReport(display);
  return {
    text: syncFromModel(display).text,
    views,
    bulbs: bulbTally(display),
    notes,
    shopping: takeoffText(display.title, takeoff(display), display.prices),
    shoppingNew: takeoffText(display.title, takeoff(display, { onlyNew: true }), display.prices),
    csv: displayToCsv(display),
    install: installSteps(display).map((s) => `${s.n}. ${s.id}: ${s.text}${s.done ? ' (done)' : ''}`),
    takedown: takedownSteps(display).map((s) => `${s.n}. ${s.id}: ${s.text}`),
    layout: { wide: at('wide'), tall: at('tall') },
    loads: {
      circuits: report.circuits.map((c) => [c.name, r(c.watts)!, c.approx, c.breakerAmps]),
      attention: report.attention.map((a) => [a.kind, a.items.map((i) => i.text)]),
    },
  };
}

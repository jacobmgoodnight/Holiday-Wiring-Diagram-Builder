/**
 * Saved-project compatibility: a backup saved by an earlier version reopens with the same model,
 * the same IDs and the same measurements, cables, lists and layout (PLAN.md, D80).
 *
 * To record a new digest on purpose: UPDATE_GOLDEN=1 npx vitest run src/compat
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BACKUP_VERSION, makeBackup, parseBackup, planImport } from '../export/backup';
import { copyForNextYear } from '../model/season';
import { syncFromModel } from '../outline/sync';
import { docFromSnapshot, docFromStored, docWithDraft, reopen, snapshotOf } from '../store/doc';
import { toStored } from '../store/types';
import { projectDigest } from './digest';

const root = new URL('../../fixtures/', import.meta.url);
const backupText = readFileSync(new URL('saved-project-2026.backup.json', root), 'utf8');
const goldenUrl = new URL('saved-project-2026.golden.json', root);
const backup = parseBackup(backupText);
const saved = backup.displays[0];

if (process.env.UPDATE_GOLDEN) writeFileSync(goldenUrl, JSON.stringify(projectDigest(docFromStored(saved).result.display), null, 1) + '\n');
const golden = JSON.parse(readFileSync(goldenUrl, 'utf8'));

describe('a project saved by an earlier version', () => {
  it('is a valid backup with its photos', () => {
    expect(backup.version).toBeLessThanOrEqual(BACKUP_VERSION);
    expect(backup.displays).toHaveLength(1);
    expect(backup.photos?.map((p) => p.id)).toEqual(['ph-front', 'ph-side']);
    expect(saved.display.views?.map((v) => v.photoId)).toEqual(['ph-front', 'ph-side']);
  });

  it('reopens with the same model, text and IDs', () => {
    const doc = docFromStored(saved);
    expect(doc.id).toBe(saved.id);
    expect(doc.text).toBe(saved.text);
    expect(doc.result.display).toEqual(saved.display);
    expect(doc.result.lineNodeIds.map((x) => x ?? null)).toEqual(saved.lineNodeIds);
    expect(doc.result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('produces the recorded lengths, bulbs, cables, lists, layout and load check', () => {
    const digest = projectDigest(docFromStored(saved).result.display);
    // Section by section first, so a failure says what changed.
    expect(digest.views).toEqual(golden.views);
    expect(digest.bulbs).toEqual(golden.bulbs);
    expect(digest.notes).toEqual(golden.notes);
    expect(digest.shopping).toBe(golden.shopping);
    expect(digest.csv).toBe(golden.csv);
    expect(digest.install).toEqual(golden.install);
    expect(digest.layout).toEqual(golden.layout);
    expect(digest).toEqual(golden);
  });

  it('saves again unchanged (only the time moves)', () => {
    const doc = docFromStored(saved);
    const again = toStored(doc.text, doc.result.display, doc.result.lineNodeIds, saved.updatedAt + 1000);
    expect({ ...again, updatedAt: saved.updatedAt }).toEqual(saved);
    // And through a JSON backup and back.
    const round = parseBackup(JSON.stringify(makeBackup([again], new Date(0), backup.photos)));
    expect(docFromStored(round.displays[0]).result.display).toEqual(saved.display);
  });

  it('writes the same outline after a model edit round trip', () => {
    expect(syncFromModel(saved.display).text).toBe(saved.text);
  });

  it('imports beside itself as a copy, keeping photos and measurements', () => {
    const [copy] = planImport(new Set([saved.id]), backup.displays, () => 'd-copy', 5);
    expect(copy.id).toBe('d-copy');
    expect(copy.title).toBe(`${saved.title} (imported)`);
    expect(copy.text.split('\n')[0]).toBe(`# ${saved.title} (imported)`);
    const digest = projectDigest(docFromStored(copy).result.display);
    expect(digest.views).toEqual(golden.views);
    expect(digest.bulbs).toEqual(golden.bulbs);
  });

  it('keeps an unsaved edit on top of the saved project (crash recovery)', () => {
    const stored = docFromStored(saved);
    const text = saved.text.replace('O03 Back porch outlet', 'O03 Back porch outlet [new]');
    const recovered = docWithDraft(stored, text);
    expect(recovered.result.display.nodes.O03.isNew).toBe(true);
    // Everything the outline cannot express survives the edit.
    expect(recovered.result.display.views).toEqual(saved.display.views);
    expect(recovered.result.display.nodes.L01.placements).toEqual(saved.display.nodes.L01.placements);
    expect(recovered.result.display.prices).toEqual(saved.display.prices);
  });

  it('reopens with a crash draft only when it is newer, different and of this display', () => {
    const text = saved.text.replace('O03 Back porch outlet', 'O03 Back porch outlet [new]');
    const later = saved.updatedAt + 1;
    const used = reopen(saved, { id: saved.id, text, at: later });
    expect(used.recovered).toBe(true);
    expect(used.doc.text).toBe(text);
    expect(used.doc.result.display.nodes.L01.placements).toEqual(saved.display.nodes.L01.placements);
    for (const draft of [null, { id: 'd-other', text, at: later }, { id: saved.id, text, at: saved.updatedAt }, { id: saved.id, text: saved.text, at: later }]) {
      const r = reopen(saved, draft);
      expect(r.recovered).toBe(false);
      expect(r.doc.result.display).toEqual(saved.display);
    }
  });

  it('restores a restore point into the open document', () => {
    const doc = docFromStored(saved);
    const snap = snapshotOf(doc, 'manual', 7);
    expect(snap).toMatchObject({ displayId: saved.id, at: 7, reason: 'manual', title: saved.title, itemCount: Object.keys(saved.display.nodes).length });
    const restored = docFromSnapshot(saved.id, snap);
    expect(restored.result.display).toEqual(saved.display);
  });

  it('copies for next year with the photos measured the same', () => {
    const next = copyForNextYear(saved.display, 'd-next', 'Christmas 2027');
    const digest = projectDigest(next);
    expect(digest.views.map((v) => v.items)).toEqual(golden.views.map((v: { items: unknown }) => v.items));
  });

  it('still reads a version 1 backup (before photos)', () => {
    const v1 = JSON.stringify({ format: 'wiring-sketchpad-backup', version: 1, exportedAt: '2026-11-01T00:00:00.000Z', displays: backup.displays });
    expect(parseBackup(v1).displays[0].id).toBe(saved.id);
  });
});

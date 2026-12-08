import { describe, expect, it } from 'vitest';
import { buildDisplay } from '../outline/build';
import { photoIdsOf } from '../export/backup';
import { planPhotoIds, renamePhotos } from './photos';
import { copyForNextYear } from './season';
import type { Display, PhotoView } from './types';

const view = (id: string, photoId: string): PhotoView => ({ id, name: id, photoId, width: 100, height: 80, placements: [], runs: [] }) as unknown as PhotoView;

const plan = (): Display => {
  const d = buildDisplay('# Smith house\nO01 Front porch outlet\n  L01 C9 roofline run\n').display;
  d.views = [view('v1', 'ph-a'), view('v2', 'ph-b'), view('v3', 'ph-a')];
  d.sheet = { who: 'Smith house · 12 Example St', notes: 'Gate code 4411', photo: { photoId: 'ph-night', width: 1200, height: 900 } };
  return d;
};

describe("a plan's photos (D91)", () => {
  it('lists the photo views and the lit-up photo, once each', () => {
    expect(planPhotoIds(plan())).toEqual(['ph-a', 'ph-b', 'ph-night']);
    expect(photoIdsOf(plan())).toEqual(['ph-a', 'ph-b', 'ph-night']);
    expect(planPhotoIds(undefined)).toEqual([]);
    expect(planPhotoIds({ views: undefined, sheet: undefined })).toEqual([]);
  });

  it('the lit-up photo can be the same photo as a view', () => {
    const d = plan();
    d.sheet = { photo: { photoId: 'ph-b', width: 100, height: 80 } };
    expect(planPhotoIds(d)).toEqual(['ph-a', 'ph-b']);
  });

  it('renames every photo the plan uses, and nothing else', () => {
    const d = plan();
    const out = renamePhotos(d, (id) => `new-${id}`);
    expect(out.views?.map((v) => v.photoId)).toEqual(['new-ph-a', 'new-ph-b', 'new-ph-a']);
    expect(out.sheet).toEqual({ who: 'Smith house · 12 Example St', notes: 'Gate code 4411', photo: { photoId: 'new-ph-night', width: 1200, height: 900 } });
    // The plan it came from is left as it was.
    expect(d.sheet?.photo?.photoId).toBe('ph-night');
    expect(d.views?.[0].photoId).toBe('ph-a');
    const bare = buildDisplay('O01 Outlet\n').display;
    expect(renamePhotos(bare, (id) => `x${id}`)).toEqual(bare);
  });
});

describe('the sheet travels with the plan', () => {
  it('kept across text edits', () => {
    const text = '# Smith house\nO01 Front porch outlet\n  L01 C9 roofline run\n';
    const first = buildDisplay(text);
    first.display.sheet = { notes: 'Timer in the garage' };
    const again = buildDisplay(`${text}  L02 Wreath\n`, { previous: { display: first.display, text, lineNodeIds: first.lineNodeIds } });
    expect(again.display.sheet).toEqual({ notes: 'Timer in the garage' });
  });

  it('an empty sheet is not stored', () => {
    const text = 'O01 Outlet\n';
    const first = buildDisplay(text);
    first.display.sheet = { notes: '', who: '' };
    const again = buildDisplay(text, { previous: { display: first.display, text, lineNodeIds: first.lineNodeIds } });
    expect('sheet' in again.display).toBe(false);
  });

  it("next year's copy keeps the notes and the photo", () => {
    const next = copyForNextYear(plan(), 'display-next');
    expect(next.sheet?.notes).toBe('Gate code 4411');
    expect(planPhotoIds(next)).toContain('ph-night');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { docFromText } from '../store/doc';
import { type SaveState, autosaver } from './autosave';
import type { Draft } from './drafts';

/** An autosaver over an in-memory store and draft, recording what it did. */
function rig(opts: { enabled?: boolean; failSave?: boolean } = {}) {
  const saved: string[] = [];
  const states: SaveState[] = [];
  let draft: Draft | null = null;
  let afterSaves = 0;
  let release: (() => void) | undefined;
  let hold = false;
  const saver = autosaver({
    enabled: () => opts.enabled ?? true,
    save: async (d) => {
      if (opts.failSave) throw new Error('quota');
      if (hold) await new Promise<void>((r) => (release = r));
      saved.push(d.text);
    },
    readDraft: () => draft,
    writeDraft: (d) => {
      draft = d;
    },
    onState: (s) => states.push(s),
    afterSave: () => afterSaves++,
    now: () => 1000,
  });
  return {
    saver,
    saved,
    states,
    draft: () => draft,
    afterSaves: () => afterSaves,
    holdSaves: () => {
      hold = true;
    },
    releaseSave: () => {
      hold = false;
      release?.();
    },
  };
}

const doc = (text: string, id = 'd-1') => docFromText(id, text);

describe('autosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('drafts every edit at once and saves once edits stop', async () => {
    const r = rig();
    r.saver.schedule(doc('Title: A'));
    r.saver.schedule(doc('Title: AB'));
    expect(r.draft()).toEqual({ id: 'd-1', text: 'Title: AB', at: 1000 });
    expect(r.states).toEqual(['saving', 'saving']);
    expect(r.saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(399);
    expect(r.saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.saved).toEqual(['Title: AB']);
    expect(r.states.at(-1)).toBe('saved');
    expect(r.draft()).toBeNull();
    expect(r.afterSaves()).toBe(1);
  });

  it('flush saves what is waiting now, and does nothing when nothing is', async () => {
    const r = rig();
    await r.saver.flush();
    expect(r.saved).toEqual([]);
    r.saver.schedule(doc('Title: A'));
    await r.saver.flush();
    expect(r.saved).toEqual(['Title: A']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(r.saved).toEqual(['Title: A']);
  });

  it('keeps the draft of an edit made while a save was running', async () => {
    const r = rig();
    r.holdSaves();
    r.saver.schedule(doc('Title: A'));
    const first = r.saver.flush();
    r.saver.schedule(doc('Title: AB'));
    r.releaseSave();
    await first;
    expect(r.saved).toEqual(['Title: A']);
    // Still saving the newer text; its crash draft stays until that save.
    expect(r.states.at(-1)).toBe('saving');
    expect(r.draft()?.text).toBe('Title: AB');
    await vi.advanceTimersByTimeAsync(400);
    expect(r.saved).toEqual(['Title: A', 'Title: AB']);
    expect(r.draft()).toBeNull();
  });

  it('leaves a draft of another display alone', async () => {
    const r = rig();
    r.saver.schedule(doc('Title: A', 'd-1'));
    r.saver.schedule(doc('Title: B', 'd-2'));
    await r.saver.saveNow(doc('Title: A', 'd-1'));
    expect(r.draft()?.id).toBe('d-2');
  });

  it('cancel drops what is waiting (deleting the display)', async () => {
    const r = rig();
    r.saver.schedule(doc('Title: A'));
    r.saver.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    await r.saver.flush();
    expect(r.saved).toEqual([]);
  });

  it('saveNow saves a given display, waiting or not', async () => {
    const r = rig();
    await r.saver.saveNow(doc('Title: Kept'));
    expect(r.saved).toEqual(['Title: Kept']);
  });

  it('a failed save says so and keeps the crash draft', async () => {
    const r = rig({ failSave: true });
    r.saver.schedule(doc('Title: A'));
    await r.saver.flush();
    expect(r.states.at(-1)).toBe('failed');
    expect(r.draft()?.text).toBe('Title: A');
    expect(r.afterSaves()).toBe(0);
  });

  it('without storage nothing is drafted or saved', async () => {
    const r = rig({ enabled: false });
    expect(r.saver.schedule(doc('Title: A'))).toBe(false);
    await r.saver.flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(r.saved).toEqual([]);
    expect(r.draft()).toBeNull();
    expect(r.states).toEqual([]);
  });
});

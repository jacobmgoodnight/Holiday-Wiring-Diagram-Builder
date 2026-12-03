import { useEffect, useMemo, useRef } from 'react';
import { type Autosaver, type SaveState, autosaver } from '../browser/autosave';
import { readDraft, writeDraft } from '../browser/drafts';
import { saveDisplay, scope } from '../store/backend';
import type { Doc } from '../store/doc';
import { toStored } from '../store/types';

interface Options {
  /** False when the browser cannot store anything. */
  persist: { current: boolean };
  setSave: (s: SaveState) => void;
  /** After a save went through. */
  afterSave: () => void;
  /** Goes up with every scheduled edit, so a sync can tell the user edited while it ran. */
  editSeq: { current: number };
}

/**
 * The open display's autosave: a crash draft on every edit, a save once edits stop, and a save
 * at once when the page is hidden. The returned functions keep their identity across renders.
 */
export function useAutosave(options: Options): Autosaver {
  const latest = useRef(options);
  latest.current = options;
  const saver = useMemo(() => {
    const inner = autosaver({
      enabled: () => latest.current.persist.current,
      save: (d: Doc) => saveDisplay(toStored(d.text, d.result.display, d.result.lineNodeIds)),
      readDraft: () => readDraft(scope()),
      writeDraft: (d) => writeDraft(scope(), d),
      onState: (s) => latest.current.setSave(s),
      afterSave: () => latest.current.afterSave(),
    });
    return {
      ...inner,
      schedule: (d: Doc) => {
        const scheduled = inner.schedule(d);
        if (scheduled) latest.current.editSeq.current++;
        return scheduled;
      },
    };
  }, []);

  useEffect(() => {
    const hide = () => void saver.flush();
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [saver]);

  return saver;
}

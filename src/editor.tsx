/**
 * The editor as a component another app mounts (the Goodnight Glow CRM's Display screen). The
 * host passes the backend (where displays, photos, restore points and presets live). To open a
 * different house or display, the host remounts it with a new `key`.
 *
 * The host brings the styles: styles.css scoped under `.gg-builder`, so they never reach the
 * page around it (the CRM generates that from this stylesheet).
 */
import { useState } from 'react';
import { App } from './App';
import { setBackend, type DisplayBackend } from './store/backend';

export function DisplayEditor({ backend }: { backend: DisplayBackend }) {
  // Installed before the editor's first effect runs (it loads the display from the backend).
  useState(() => {
    setBackend(backend);
    return null;
  });
  return (
    <div className="gg-builder" data-theme={backend.features.themes ? undefined : 'light'}>
      <App />
    </div>
  );
}

export { clearUnsavedEdit } from './browser/drafts';
export type { DisplayBackend, DisplaySummary, SheetDefaults } from './store/backend';
export type { Snapshot, StoredDisplay, StoredPhoto } from './store/types';

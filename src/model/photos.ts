/**
 * The photos a plan uses (pure): those its photo views show, and its own photo of it lit up for
 * the install sheet (D91). Backups, copies, sync and the clean-up of unused photos all ask here,
 * so a photo kept anywhere in a plan travels with it.
 */
import type { Display } from './types';

export function planPhotoIds(d: Pick<Display, 'views' | 'sheet'> | undefined): string[] {
  if (!d) return [];
  const ids = (d.views ?? []).map((v) => v.photoId);
  if (d.sheet?.photo) ids.push(d.sheet.photo.photoId);
  return [...new Set(ids)];
}

/** The plan with its photos under other ids (a host that stores a photo under its own id). */
export function renamePhotos<T extends Pick<Display, 'views' | 'sheet'>>(d: T, idFor: (id: string) => string): T {
  const out = { ...d };
  if (d.views) out.views = d.views.map((v) => ({ ...v, photoId: idFor(v.photoId) }));
  if (d.sheet?.photo) out.sheet = { ...d.sheet, photo: { ...d.sheet.photo, photoId: idFor(d.sheet.photo.photoId) } };
  return out;
}

/**
 * A view from above as a photo (D90): the pictures `snapshotPlan` names, fetched from the State's
 * or USGS's server (both allow it, and send CORS headers) and drawn into one JPEG, with the
 * imagery's credit along the bottom. Nothing goes anywhere but those servers.
 */
import type { SnapshotPlan } from '../photo/aerial';

/** Requests at a time (Indiana's server draws each picture on request: be kind to it). */
const AT_ONCE = 6;
/** A picture not in after this long is asked for again (twice at most). */
const WAIT_MS = 20_000;

async function picture(url: string): Promise<{ img: HTMLImageElement; src: string }> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), WAIT_MS);
    try {
      const res = await fetch(attempt ? `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}` : url, { mode: 'cors', credentials: 'omit', signal: ctl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const src = URL.createObjectURL(await res.blob());
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
      } catch (e) {
        URL.revokeObjectURL(src);
        throw e;
      }
      return { img, src };
    } catch (e) {
      last = e;
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw last;
}

/** Draw the view as a JPEG. `credit` goes along the bottom ("Imagery: … · photo 2022 · north is up"). */
export async function drawSnapshot(plan: SnapshotPlan, credit: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot make photos.');
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(0, 0, plan.width, plan.height);
  const queue = [...plan.tiles];
  let failed = 0;
  const worker = async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      try {
        const { img, src } = await picture(t.url);
        // A hair bigger, so no seams show between pictures.
        ctx.drawImage(img, t.left, t.top, t.size + 0.5, t.size + 0.5);
        URL.revokeObjectURL(src);
      } catch {
        failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker));
  if (failed) throw new Error("Part of the aerial photo didn't load. Try again in a moment, or pick another photo at the top.");
  // The credit, small, on a dark band along the bottom.
  const size = Math.max(11, Math.round(plan.width / 90));
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const band = Math.round(size * 1.8);
  ctx.fillStyle = 'rgb(15 23 42 / 0.65)';
  ctx.fillRect(0, plan.height - band, plan.width, band);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(credit, Math.round(size * 0.6), plan.height - band / 2, plan.width - size * 1.2);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (!blob) throw new Error('Could not save the photo.');
  return blob;
}

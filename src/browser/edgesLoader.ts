/** Browser-only part of photo/edges.ts: decode a photo through Image + canvas, once per photo. */
import { type EdgeMap, edgeMapFromPixels } from '../photo/edges';

const cache = new Map<string, Promise<EdgeMap>>();

/** The edge map of a photo, worked out once per photo (about 640 px across). */
export function loadEdgeMap(photoUrl: string, width: number, height: number): Promise<EdgeMap> {
  const hit = cache.get(photoUrl);
  if (hit) return hit;
  const job = new Promise<EdgeMap>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(width, height));
      const w = Math.max(8, Math.round(width * k));
      const h = Math.max(8, Math.round(height * k));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return reject(new Error('No canvas'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(edgeMapFromPixels(ctx.getImageData(0, 0, w, h).data, w, h, width / w));
    };
    img.onerror = () => reject(new Error('Could not read the photo'));
    img.src = photoUrl;
  });
  cache.set(photoUrl, job);
  job.catch(() => cache.delete(photoUrl));
  return job;
}

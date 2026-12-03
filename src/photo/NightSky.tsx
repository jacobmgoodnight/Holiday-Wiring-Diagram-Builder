import { forwardRef, useLayoutEffect, useRef } from 'react';
import { paintNightSky } from '../browser/night';
import type { PhotoView } from '../model/types';

/** The night shade: a small canvas stretched over the photo (see paintNightSky). */
export const NightSky = forwardRef<HTMLCanvasElement, { view: PhotoView; level: number }>(function NightSky({ view, level }, ref) {
  const own = useRef<HTMLCanvasElement | null>(null);
  const w = 256;
  const h = Math.max(16, Math.round((w * view.height) / Math.max(1, view.width)));
  useLayoutEffect(() => {
    const ctx = own.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    paintNightSky(ctx, w, h, level);
  }, [w, h, level]);
  return (
    <canvas
      ref={(el) => {
        own.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      className="night-sky"
      width={w}
      height={h}
      aria-hidden="true"
    />
  );
});

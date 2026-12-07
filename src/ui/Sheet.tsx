import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from 'react';

/** Modal sheet (bottom sheet on phones). Escape or tapping outside closes it. */
export function Sheet({ title, onClose, children, className, focus }: { title: string; onClose: () => void; children: ReactNode; className?: string; focus?: RefObject<HTMLInputElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Focus the sheet once when it opens (not on every render, which would pull focus out of
  // the text fields inside it). With `focus`, that field instead, all selected: a layout
  // effect, so when the sheet is opened from a tap (flushSync) it runs inside the tap, and an
  // iPhone puts its keyboard up.
  useLayoutEffect(() => {
    if (focus?.current) {
      focus.current.focus();
      focus.current.select();
    } else ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className={`sheet${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <strong>{title}</strong>
          <button type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

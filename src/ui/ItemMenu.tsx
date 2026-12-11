import { type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** What a menu is for: an item, an open female or socket, an empty spot, or a full end female. */
export type MenuTarget =
  | { kind: 'node'; id: string }
  /** An open female or unused socket; `index` for an inline female on the photo (it can come off). */
  | { kind: 'socket'; parent: string; port?: string; index?: number }
  /** The plan's empty space. */
  | { kind: 'plan' }
  /** An empty spot on the photo (0..1 across and down). */
  | { kind: 'photo'; at: [number, number] }
  /** "+ Plug in" on a string whose only female, at the end, is in use (D102). */
  | { kind: 'full'; id: string };

/** One choice in an item's menu (D103). */
export interface MenuEntry {
  key: string;
  label: string;
  run: () => void;
  /** Keyboard shortcut shown on a computer ("Tab", "F2"). */
  hint?: string;
  danger?: boolean;
  /** A tick for a setting that is on (GFCI, Needs fixing). */
  on?: boolean;
  /** Entries of a new group start with a thin line. */
  group?: string;
}

interface Props {
  /** "L05 Porch minis": what the menu is for. */
  title: string;
  /** A line under the title ("L05's end female is in use"). */
  note?: ReactNode;
  entries: MenuEntry[];
  /** Where it opens on a computer (the click, or the ⋯ button). */
  at?: { x: number; y: number };
  /** On a phone: a sheet from the bottom with big rows. */
  sheet: boolean;
  onClose: () => void;
}

/**
 * The menu for an item, a socket or a spot (D103): right-click on a computer opens it where you
 * clicked; on a phone, press and hold (or the ⋯ button) opens it as a sheet from the bottom. The
 * same entries as the ⋯ button in the selection bar, so nothing is only in one of them.
 */
export function ItemMenu({ title, note, entries, at, sheet, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  /**
   * A press that starts after the menu opened. The finger that held it open lifts over the menu
   * (or its backdrop): that lift is not a choice. Keys (detail 0) always count.
   */
  const armed = useRef(false);
  const fresh = (e: React.MouseEvent) => e.detail === 0 || armed.current;
  const close = useRef(onClose);
  close.current = onClose;

  // A computer: open at the pointer, kept inside the window.
  useLayoutEffect(() => {
    if (sheet || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const x = at?.x ?? window.innerWidth / 2 - r.width / 2;
    const y = at?.y ?? window.innerHeight / 3;
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
  }, [sheet, at?.x, at?.y, entries.length]);

  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]')?.focus({ preventScroll: true });
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      close.current();
    };
    // A click or tap anywhere else closes it, as menus do; so does scrolling the page or wheel-zooming.
    const down = (e: PointerEvent) => {
      if (box.current && e.target instanceof Node && box.current.contains(e.target)) return;
      if (!sheet) close.current();
    };
    const away = () => close.current();
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('resize', away);
    if (!sheet) window.addEventListener('wheel', away, { passive: true });
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('resize', away);
      window.removeEventListener('wheel', away);
    };
  }, [sheet]);

  const onKey = (e: KeyboardEvent) => {
    const items = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (j: number) => items[(j + items.length) % items.length]?.focus();
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Tab') close.current();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const list = (
    <div
      className={`item-menu${sheet ? ' as-sheet' : ''}`}
      role="menu"
      aria-label={title}
      ref={box}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
      style={sheet ? undefined : pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e: RPointerEvent) => {
        armed.current = true;
        e.stopPropagation();
      }}
    >
      <div className="item-menu-head">
        <strong>{title}</strong>
        {note && <span className="item-menu-note">{note}</span>}
      </div>
      {entries.map((m, i) => (
        <button
          key={m.key}
          type="button"
          role={m.on === undefined ? 'menuitem' : 'menuitemcheckbox'}
          aria-checked={m.on === undefined ? undefined : m.on}
          className={`${m.danger ? 'danger' : ''}${i > 0 && m.group !== entries[i - 1].group ? ' menu-split' : ''}`}
          onClick={(e) => {
            if (!fresh(e)) return;
            close.current();
            m.run();
          }}
        >
          <span className="item-menu-label">
            {m.on !== undefined && <span className="tick" aria-hidden="true">{m.on ? '✓' : ''}</span>}
            {m.label}
          </span>
          {m.hint && !sheet && <kbd aria-hidden="true">{m.hint}</kbd>}
        </button>
      ))}
      {sheet && (
        <button type="button" className="item-menu-cancel" onClick={(e) => fresh(e) && close.current()}>
          Cancel
        </button>
      )}
    </div>
  );
  if (!sheet) return list;
  return (
    <div
      className="sheet-backdrop item-menu-backdrop"
      onPointerDown={() => {
        armed.current = true;
      }}
      onClick={(e) => fresh(e) && close.current()}
    >
      {list}
    </div>
  );
}

/** Phones: a press held still this long opens the menu (moving first pans or drags instead). */
export const HOLD_MS = 500;
/** How far a finger may wander while holding (px). */
export const HOLD_SLOP = 10;

/** A short buzz where phones allow it (Android; iPhones ignore it). */
export function buzz() {
  try {
    navigator.vibrate?.(12);
  } catch {
    // not allowed here
  }
}

/**
 * Press and hold on a touch screen (D103): calls `onHold` after HOLD_MS if the finger stays put
 * (it returns false when there is nothing to open there), and swallows the lift and click that follow so the hold does not also select or open something. Wire
 * its handlers in the capture phase of the area's root. Mouse and pen are left alone (right-click
 * covers them). Android also sends a contextmenu event for a long press: `fired()` says whether
 * the hold already opened the menu, so that one is ignored.
 */
export function useHold(onHold: (target: Element, x: number, y: number) => boolean | void, enabled = true) {
  const st = useRef<{ id: number; x: number; y: number; target: Element; timer: number } | null>(null);
  /** The menu opened and the finger is still down: its lift and click are not a tap. */
  const held = useRef<number | null>(null);
  const swallowClickUntil = useRef(0);
  const firedAt = useRef(0);
  const cb = useRef(onHold);
  cb.current = onHold;
  const cancel = () => {
    if (st.current) window.clearTimeout(st.current.timer);
    st.current = null;
  };
  useEffect(() => cancel, []);
  return {
    /** The hold opened the menu just now (Android's own long-press contextmenu is then ignored). */
    fired: () => Date.now() - firedAt.current < 1500,
    handlers: {
      onPointerDownCapture: (e: RPointerEvent) => {
        if (st.current) {
          cancel(); // a second finger: a pinch, not a hold
          return;
        }
        if (!enabled || e.pointerType !== 'touch' || !e.isPrimary || !(e.target instanceof Element)) return;
        const { pointerId: id, clientX: x, clientY: y, target } = e;
        const timer = window.setTimeout(() => {
          st.current = null;
          // Nothing to open here (a button over the photo, the toolbar): the press carries on.
          if (cb.current(target, x, y) === false) return;
          held.current = id;
          firedAt.current = Date.now();
          buzz();
        }, HOLD_MS);
        st.current = { id, x, y, target, timer };
      },
      onPointerMoveCapture: (e: RPointerEvent) => {
        const s = st.current;
        if (s && s.id === e.pointerId && Math.hypot(e.clientX - s.x, e.clientY - s.y) > HOLD_SLOP) cancel();
        if (held.current === e.pointerId) e.stopPropagation(); // no panning under the open menu
      },
      onPointerUpCapture: (e: RPointerEvent) => {
        cancel();
        if (held.current !== e.pointerId) return;
        held.current = null;
        swallowClickUntil.current = Date.now() + 500;
        e.stopPropagation();
      },
      onPointerCancelCapture: (e: RPointerEvent) => {
        cancel();
        if (held.current === e.pointerId) held.current = null;
      },
      onClickCapture: (e: React.MouseEvent) => {
        if (Date.now() < swallowClickUntil.current) {
          swallowClickUntil.current = 0;
          e.stopPropagation();
          e.preventDefault();
        }
      },
    },
  };
}

/**
 * Pressing, panning and dragging with a mouse on the photo and the map (D105).
 *
 * Only the main button presses: a right-click opens the menu, and the wheel button does
 * nothing (on Windows it would start the browser's autoscroll, which keeps the button's
 * release from the page). A move with no button down means a press ended where the page
 * couldn't see it (autoscroll, a menu, the window losing focus): the press is forgotten, so the
 * photo never follows a mouse with no button held.
 */
import type { MouseEvent as RMouseEvent, PointerEvent as RPointerEvent } from 'react';

/** A mouse button other than the main one: never a pan, drag or tap. */
export const otherButton = (e: RPointerEvent) => e.pointerType === 'mouse' && e.button !== 0;

/** A mouse or pen move with nothing pressed: the press it belonged to is over. */
export const released = (e: RPointerEvent) => e.pointerType !== 'touch' && e.buttons === 0;

/** The wheel button pressed over the photo or map: not the browser's autoscroll. */
export const noAutoscroll = (e: RMouseEvent) => {
  if (e.button === 1) e.preventDefault();
};

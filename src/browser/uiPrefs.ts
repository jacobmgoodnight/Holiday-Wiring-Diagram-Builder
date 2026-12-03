/**
 * Small screen choices remembered on this device (localStorage): the tab, the plan's layout,
 * automatic extension cords. Private browsing keeps them for this visit only.
 */
import type { LayoutDirection } from '../diagram/layout';

/** The app's tabs. */
export type Mode = 'photo' | 'plan' | 'install';

const TAB_KEY = 'wiring-sketchpad.tab';
const LAYOUT_KEY = 'wiring-sketchpad.layout';
/** The very first version's outline, offered again if it is still here. */
const PHASE0_KEY = 'wiring-sketchpad.phase0.outline';
/** Photo: add extension cords automatically when a strand does not reach ("1" or "0"). */
const AUTO_CORDS_KEY = 'wiring-sketchpad.autoCords';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: this visit only
  }
};

/** A phone-sized screen. */
export const isPhone = () => window.matchMedia('(max-width: 720px)').matches;
/** A mouse or trackpad (not a finger). */
export const finePointer = () => window.matchMedia('(pointer: fine)').matches;

/** The tab you were on last (Photo the first time). */
export function readTab(): Mode {
  const t = read(TAB_KEY);
  return t === 'plan' || t === 'install' ? t : 'photo';
}
export const writeTab = (m: Mode) => write(TAB_KEY, m);

/** Wide (left to right) or tall (indented): your choice, else tall on phones. */
export function readLayout(): LayoutDirection {
  const v = read(LAYOUT_KEY);
  if (v === 'wide' || v === 'tall') return v;
  return isPhone() ? 'tall' : 'wide';
}
export const writeLayout = (d: LayoutDirection) => write(LAYOUT_KEY, d);

export const readPhase0 = (): string | null => read(PHASE0_KEY);

/** Extension cords go in automatically unless turned off. */
export const readAutoCords = () => read(AUTO_CORDS_KEY) !== '0';
export const writeAutoCords = (on: boolean) => write(AUTO_CORDS_KEY, on ? '1' : '0');

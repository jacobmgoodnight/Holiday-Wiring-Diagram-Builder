import { useEffect, useState } from 'react';

type Theme = 'auto' | 'light' | 'dark';
const KEY = 'wiring-sketchpad.theme';
const NEXT: Record<Theme, Theme> = { auto: 'light', light: 'dark', dark: 'auto' };
const LABEL: Record<Theme, string> = { auto: 'Theme: auto', light: 'Theme: light', dark: 'Theme: dark' };

function read(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

/** The light/dark switch: a button in the header, or (on a phone, where the plan's name needs the room) an entry in ⋯. */
export function ThemeButton({ menuItem = false }: { menuItem?: boolean }) {
  const [theme, setTheme] = useState<Theme>(read);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* per-device convenience only */
    }
  }, [theme]);
  const glyph = theme === 'auto' ? '◐' : theme === 'light' ? '☀' : '☾';
  if (menuItem)
    return (
      <button type="button" role="menuitem" onClick={() => setTheme(NEXT[theme])}>
        <span aria-hidden="true">{glyph}</span> {LABEL[theme]}
      </button>
    );
  return (
    <button type="button" onClick={() => setTheme(NEXT[theme])} aria-label={LABEL[theme]} title={LABEL[theme]}>
      {glyph}
    </button>
  );
}

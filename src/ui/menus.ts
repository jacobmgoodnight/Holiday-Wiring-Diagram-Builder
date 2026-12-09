import { useEffect } from 'react';

/** The app's ⋯ menus (plain <details>): the plan's, the photo's and the diagram's. */
const OPEN = 'details.menu[open], details.export[open]';

/**
 * A ⋯ menu closes when you tap or click anywhere outside it, or press Escape (which then does
 * nothing else), as menus do elsewhere. Before, it stayed open over the photo until you tapped ⋯
 * again (D95).
 */
export function useMenusClose() {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const at = e.target instanceof Node ? e.target : null;
      for (const d of document.querySelectorAll<HTMLDetailsElement>(OPEN)) if (!at || !d.contains(at)) d.open = false;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const open = [...document.querySelectorAll<HTMLDetailsElement>(OPEN)];
      if (!open.length) return;
      for (const d of open) {
        const inside = document.activeElement && d.contains(document.activeElement);
        d.open = false;
        if (inside) d.querySelector('summary')?.focus();
      }
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
    };
  }, []);
}

/**
 * What kind of light an item is (pure, no other imports): drawn as lights, as an area, and its
 * run style. Kept apart from geometry so the plan's layout can colour cards by it (D88)
 * without an import cycle.
 */
import type { DisplayNode } from '../model/types';

/** Load categories drawn as lights on the photo (everything else is a marker). */
export const DRAWN_CATEGORIES = new Set(['c9', 'mini', 'icicle', 'pixel', 'pathway', 'tree']);

export function drawnAsLights(node: Pick<DisplayNode, 'kind' | 'category'>): boolean {
  return node.kind === 'load' && DRAWN_CATEGORIES.has(node.category ?? '');
}

/** Net lights, bush wraps and lit trees are outlined as an area instead of a run. */
export function drawsAsArea(node: Pick<DisplayNode, 'label' | 'category'>): boolean {
  return node.category === 'tree' || /\b(net|nets|bush|bushes|shrubs?|hedges?|boxwood)\b/i.test(node.label);
}

export type RunStyle = 'c9' | 'mini' | 'icicle' | 'pixel' | 'pathway' | 'plain';

export function runStyle(node: Pick<DisplayNode, 'category'>): RunStyle {
  switch (node.category) {
    case 'c9':
    case 'mini':
    case 'icicle':
    case 'pixel':
    case 'pathway':
      return node.category;
    case 'tree':
    case 'wreath':
      return 'mini';
    default:
      return 'plain';
  }
}

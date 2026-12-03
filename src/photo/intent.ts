/** What the next tap on a photo does, and what a light being drawn looks like (types only, pure). */
import type { Target } from '../model/actions';
import type { DisplayNode } from '../model/types';

/** What the next tap on the photo does. */
export type PhotoIntent =
  /** Tap once to put an item (or a new one from a preset) on the photo. */
  | { type: 'place'; nodeId?: string; presetId?: string; name: string; target?: Target }
  /** Tap along the house to draw lights; `area` outlines a bush instead. */
  | { type: 'draw'; nodeId?: string; presetId?: string; name: string; target?: Target; area?: boolean }
  | { type: 'scale' }
  /** Tap what this item plugs into; `fresh` right after adding it ("Later" instead of Cancel). */
  | { type: 'move'; nodeId: string; fresh?: boolean }
  /** An open female was tapped: tap the strand or item that plugs into it. */
  | { type: 'connect'; parentId: string; port: string }
  /** Tap along a run to splice inline females into it. */
  | { type: 'splice'; nodeId: string; added?: number }
  /** Install day: tap each item as you put it up (marks it installed, or back to planned). */
  | { type: 'install' };

/** What a light item looks like: a plan item, or a preset about to become one. */
export type LightNode = Pick<DisplayNode, 'id' | 'kind' | 'label' | 'category' | 'color' | 'bulbColors' | 'spacingIn' | 'smooth' | 'wireColor'>;

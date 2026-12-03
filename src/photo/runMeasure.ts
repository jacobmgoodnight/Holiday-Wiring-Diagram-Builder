/**
 * What a photo says about one placed item (pure): a run's feet and bulbs, or a lit bush's size.
 *
 * The one place these are worked out for the photo's tags, "Use ~N ft as length" and the
 * shopping list (through `lengthOf`), so they always agree. Each item uses its own scale: the
 * house, or the yard (sized where it stands) — see `scaleOnFor`.
 */
import type { DisplayNode, Placement, PhotoView } from '../model/types';
import { areaSizeFt, bulbCount, hasScale, runLengthFt, runStyle, scaleOnFor, spacingInOf } from './geometry';

/** The fields of an item that change how it measures. */
export type MeasuredNode = Pick<DisplayNode, 'category' | 'spacingIn' | 'smooth'> & { scaleOn?: DisplayNode['scaleOn'] };

export type PlacedMeasure =
  /** A run: feet along it, and its bulbs (one strand; none for plain cord). */
  | { kind: 'run'; ft: number; bulbs?: number }
  /** A lit bush or tree: width and height at its base. */
  | { kind: 'area'; w: number; h: number };

/** Feet along a run drawn on a photo, with the item's own scale; undefined until the photo is measured. */
export function placedRunFt(node: Pick<MeasuredNode, 'smooth' | 'scaleOn'>, placement: Placement, view: PhotoView): number | undefined {
  return runLengthFt(placement, view, node.smooth, scaleOnFor(view, node, placement));
}

/** A lit bush's width and height at its base, with the item's own scale; undefined until the photo is measured. */
export function placedAreaFt(node: Pick<MeasuredNode, 'scaleOn'>, placement: Placement, view: PhotoView): { w: number; h: number } | undefined {
  return areaSizeFt(placement, view, scaleOnFor(view, node, placement));
}

/** A placed run's feet and bulbs, or a bush's size; undefined for a marker or an unmeasured photo. */
export function placedMeasure(node: MeasuredNode, placement: Placement, view: PhotoView): PlacedMeasure | undefined {
  if (placement.kind === 'point' || placement.points.length < 2 || !hasScale(view)) return undefined;
  const on = scaleOnFor(view, node, placement);
  if (placement.kind === 'area') {
    const s = areaSizeFt(placement, view, on);
    return s && { kind: 'area', w: s.w, h: s.h };
  }
  const ft = runLengthFt(placement, view, node.smooth, on) ?? 0;
  return { kind: 'run', ft, bulbs: runStyle(node) !== 'plain' ? bulbCount(ft, spacingInOf(node)) : undefined };
}

/** The figures on a photo tag, after the ID: " · ~49 ft · 49 bulbs", " · ~7×5 ft", or "". */
export function placedMeasureText(m: PlacedMeasure | undefined): string {
  if (!m) return '';
  if (m.kind === 'area') return ` · ~${Math.round(m.w)}×${Math.round(m.h)} ft`;
  return ` · ~${Math.round(m.ft)} ft${m.bulbs !== undefined ? ` · ${m.bulbs} bulbs` : ''}`;
}

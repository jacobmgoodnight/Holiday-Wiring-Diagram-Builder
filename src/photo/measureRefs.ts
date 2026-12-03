/** Things of known size offered when measuring a photo (pure). */

export interface MeasureRef {
  name: string;
  ft: number;
  /** As shown on the chip: "16 ft", "6 ft 8 in". */
  size: string;
}

/** Things of known size on the house, for measuring the photo. */
export const MEASURE_REFS: MeasureRef[] = [
  { name: 'Double garage door', ft: 16, size: '16 ft' },
  { name: 'Single garage door', ft: 9, size: '8–9 ft' },
  { name: 'Front door, wide', ft: 3, size: '3 ft' },
  { name: 'Front door, tall', ft: 6.67, size: '6 ft 8 in' },
  { name: 'Window (often)', ft: 3, size: '3 ft' },
];

/**
 * Things lying in the yard, for the yard's scale (rough sizes: a tape measure is better).
 * Two at different distances let the scale follow the depth.
 */
export const YARD_REFS: MeasureRef[] = [
  { name: 'Sidewalk square (often)', ft: 5, size: '5 ft' },
  { name: 'Front walk (often)', ft: 4, size: '4 ft wide' },
  { name: 'One-car driveway', ft: 10, size: '~10 ft wide' },
  { name: 'Two-car driveway', ft: 18, size: '~18 ft wide' },
  { name: 'A car, long side', ft: 15, size: '~15 ft' },
];

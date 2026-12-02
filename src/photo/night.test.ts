import { describe, expect, it } from 'vitest';
import { DEFAULT_NIGHT_LEVEL, nightLook } from './night';

describe('dusk to night', () => {
  it('runs from a light blue dusk to a deep night, with the glow growing', () => {
    const dusk = nightLook(0);
    const night = nightLook(1);
    expect(dusk.top).toBe('rgb(158, 164, 215)');
    expect(night.top).toBe('rgb(44, 56, 104)');
    expect(nightLook(0.5).bottom).toBe('rgb(62, 61, 72)');
    expect(dusk.glow).toBeLessThan(night.glow);
    expect(dusk.saturate).toBeGreaterThan(night.saturate);
    expect(dusk.edge).toBeLessThan(night.edge);
  });

  it('keeps to 0..1, and falls back to the usual level', () => {
    expect(nightLook(-1)).toEqual(nightLook(0));
    expect(nightLook(7)).toEqual(nightLook(1));
    expect(nightLook(Number.NaN)).toEqual(nightLook(DEFAULT_NIGHT_LEVEL));
  });
});

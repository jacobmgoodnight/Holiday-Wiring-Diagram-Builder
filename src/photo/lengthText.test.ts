import { describe, expect, it } from 'vitest';
import { feetFromText } from './lengthText';

describe('a length from copied text', () => {
  it("reads Google Maps' Measure distance and other ways of writing a length", () => {
    expect(feetFromText('Total distance: 42.30 ft (12.89 m)')).toBe(42.3);
    expect(feetFromText('42.3 ft')).toBe(42.3);
    expect(feetFromText('42 ft')).toBe(42);
    expect(feetFromText('Total distance: 12.89 m (42.30 ft)')).toBe(42.3); // feet first, whichever order
    expect(feetFromText('12.89 m')).toBe(42.3);
    expect(feetFromText('1,250 ft')).toBe(1250);
    expect(feetFromText("42' 6\"")).toBe(42.5);
    expect(feetFromText('42 ft 6 in')).toBe(42.5);
    expect(feetFromText('0.1 mi')).toBe(528);
    expect(feetFromText('42,3')).toBe(42.3); // a decimal comma
    expect(feetFromText(' 42 ')).toBe(42);
  });

  it('finds nothing in text with no length', () => {
    expect(feetFromText('')).toBeUndefined();
    expect(feetFromText('Front eave')).toBeUndefined();
    expect(feetFromText('4869 Example St')).toBeUndefined();
  });
});

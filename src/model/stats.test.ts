import { describe, expect, it } from 'vitest';
import { statsText } from './graph';

describe('the plan counts in words', () => {
  it('says the same thing in the header and the side panel, singular where it is one', () => {
    expect(statsText({ nodes: 40, powerLinks: 34, signalLinks: 3 })).toBe('40 items · 34 plugged in · 3 signal links');
    expect(statsText({ nodes: 1, powerLinks: 0, signalLinks: 1 })).toBe('1 item · 0 plugged in · 1 signal link');
    expect(statsText({ nodes: 17, powerLinks: 15, signalLinks: 0 })).toBe('17 items · 15 plugged in');
  });
});

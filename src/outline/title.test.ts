import { describe, expect, it } from 'vitest';
import { buildDisplay } from './build';
import { retitle } from './title';

describe('renaming a plan', () => {
  it('rewrites the heading line, and the built plan takes the new name', () => {
    const text = '# New display 2026\nO01 Outlet\n  L01 C9 roofline run\n';
    const next = retitle(text, 'Front yard 2026');
    expect(next).toBe('# Front yard 2026\nO01 Outlet\n  L01 C9 roofline run\n');
    expect(buildDisplay(next).display.title).toBe('Front yard 2026');
    expect(buildDisplay(retitle(text, 'Halloween 2026')).display.season).toBe('halloween');
  });

  it('adds a heading when there is none, and keeps a name on one line', () => {
    expect(retitle('O01 Outlet\n', 'Back yard')).toBe('# Back yard\nO01 Outlet\n');
    expect(retitle('\n# Old\nO01 Outlet\n', 'New')).toBe('\n# New\nO01 Outlet\n');
    expect(retitle('# Old\n', 'Two\nlines')).toBe('# Two lines\n');
  });
});

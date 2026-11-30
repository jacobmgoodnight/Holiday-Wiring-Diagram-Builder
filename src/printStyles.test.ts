import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRINT_DIAGRAM_LANDSCAPE, PRINT_DIAGRAM_PORTRAIT, PRINT_LABEL_SHEET, PRINT_STYLE_HASHES } from './printStyles';

const hash = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

describe('print styles allowed by the CSP', () => {
  it('each hash matches its text exactly', () => {
    expect(PRINT_STYLE_HASHES).toEqual([PRINT_LABEL_SHEET, PRINT_DIAGRAM_LANDSCAPE, PRINT_DIAGRAM_PORTRAIT].map(hash));
  });

  it('the label sheet and plan diagram use these constants, not their own text', () => {
    const labels = readFileSync(new URL('./ui/LabelSheet.tsx', import.meta.url), 'utf8');
    const diagrams = readFileSync(new URL('./ui/PlanDiagrams.tsx', import.meta.url), 'utf8');
    expect(labels).toContain('PRINT_LABEL_SHEET');
    expect(diagrams).toContain('PRINT_DIAGRAM_LANDSCAPE');
    expect(labels + diagrams).not.toMatch(/textContent = ['`]@media print/);
  });
});

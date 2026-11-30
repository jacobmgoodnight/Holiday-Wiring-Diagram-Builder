/**
 * The only inline <style> elements the editor adds: page size and margins while printing label
 * sheets (edge to edge, so labels land where the sheet has them) and plan diagrams. A strict
 * Content-Security-Policy blocks inline styles, so the CRM allows exactly these by hash
 * (`printStyleHashes`); `printStyles.test.ts` keeps the hashes in step with the text.
 */
export const PRINT_LABEL_SHEET = '@media print { @page { size: letter; margin: 0; } }';
export const PRINT_DIAGRAM_LANDSCAPE = '@media print { @page { size: landscape; margin: 10mm; } }';
export const PRINT_DIAGRAM_PORTRAIT = '@media print { @page { size: portrait; margin: 10mm; } }';

/** CSP style-src sources for the three print styles (SHA-256, base64). */
export const PRINT_STYLE_HASHES = [
  "'sha256-Le0j1bL+2KKFIh8IJN8FJL5yTBa32JgQQXECotlzATY='",
  "'sha256-WzTqXkbKo9CbhsW9+wMHafz1udbLsyjZb7s5SprmxPs='",
  "'sha256-B+O4cGuhaY5MqlaN7ho6/fuL65Svoc730kBPr8TIfjU='",
] as const;

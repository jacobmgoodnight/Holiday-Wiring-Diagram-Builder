/**
 * A length in feet from copied text (pure): what Google Maps' Measure distance shows ("Total
 * distance: 42.30 ft (12.89 m)", "42.3 ft"), feet and inches ("42' 4\"", "42 ft 4 in"), metres
 * ("12.89 m") or a bare number (taken as feet). Rounded to a tenth of a foot; undefined when
 * there is no length in it.
 */
export function feetFromText(text: string): number | undefined {
  const t = text.replace(/,(?=\d{3}\b)/g, '').replace(/(\d),(\d)/g, '$1.$2').toLowerCase();
  const num = '(\\d+(?:\\.\\d+)?)';
  const round = (ft: number) => (ft > 0 && ft < 10_000 ? Math.round(ft * 10) / 10 : undefined);
  // Feet and inches: 42' 4", 42 ft 4 in, 42 feet 4 inches.
  const fi = new RegExp(`${num}\\s*(?:'|’|ft\\.?|feet|foot)\\s*${num}\\s*(?:"|”|in\\.?|inch(?:es)?)`).exec(t);
  if (fi) return round(Number(fi[1]) + Number(fi[2]) / 12);
  const ft = new RegExp(`${num}\\s*(?:'|’|ft\\.?\\b|feet\\b|foot\\b)`).exec(t);
  if (ft) return round(Number(ft[1]));
  const km = new RegExp(`${num}\\s*km\\b`).exec(t);
  if (km) return round(Number(km[1]) * 3280.839895);
  const m = new RegExp(`${num}\\s*(?:m|meters?|metres?)\\b`).exec(t);
  if (m) return round(Number(m[1]) * 3.280839895);
  const mi = new RegExp(`${num}\\s*(?:mi|miles?)\\b`).exec(t);
  if (mi) return round(Number(mi[1]) * 5280);
  const bare = /^\s*(\d+(?:\.\d+)?)\s*$/.exec(t);
  if (bare) return round(Number(bare[1]));
  return undefined;
}

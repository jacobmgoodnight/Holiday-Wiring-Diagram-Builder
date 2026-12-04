/**
 * Zip ties on the photo (PLAN.md D81): the dots and "2 red ties" beside an item's plug end. Only
 * for the selected item while editing, and on the take-down install sheet's photo; never at
 * night, in Save picture, or in a host's picture for mockups.
 */
import { type Ties, tieHex, tiesText } from '../export/ties';

/** The dots (outlined, so white ties show) and their words, with a halo to read on any photo. */
export function TieMark({ ties, at, u }: { ties: Ties; at: [number, number]; u: number }) {
  const hex = tieHex(ties.color);
  const n = Math.min(ties.count, 4);
  const r = 5 * u;
  const text = tiesText(ties);
  return (
    <g className="tie-mark" transform={`translate(${at[0]} ${at[1]})`} pointerEvents="none" role="img" aria-label={text}>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={(i * 2.6 + 1) * r} cy={0} r={r} fill={hex ?? '#ffffff'} fillOpacity={hex ? 1 : 0} stroke="#111827" strokeWidth={1.6 * u} />
      ))}
      <text
        x={(n * 2.6 + 0.6) * r}
        y={4.5 * u}
        fontSize={13 * u}
        fontWeight={700}
        fill="#111827"
        stroke="#ffffff"
        strokeWidth={3.5 * u}
        paintOrder="stroke"
        fontFamily="system-ui, sans-serif"
      >
        {text}
      </text>
    </g>
  );
}

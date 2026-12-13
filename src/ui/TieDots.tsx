import { type Ties, tieHex, tiesText } from '../export/ties';

/** Zip ties as dots: their colour (or outlined when there is none), one per tie. */
/** `trailing`: a space after the dots (so text next to them reads the same with or without). */
/** `decorative`: the text beside them already says it ("Add 2 red ties."), so screen readers skip the dots. */
export function TieDots({ ties, trailing, decorative }: { ties?: Ties; trailing?: boolean; decorative?: boolean }) {
  if (!ties) return null;
  const hex = tieHex(ties.color);
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': tiesText(ties) };
  // The space goes after the span: inside it (a flex box) the browser drops it, and the dots
  // touched the words ("○Disconnect").
  return (
    <>
      <span className="tie-dots" {...a11y} title={tiesText(ties)}>
        {Array.from({ length: Math.min(ties.count, 4) }, (_, i) => (
          <i key={i} style={hex ? { background: hex } : undefined} className={hex ? '' : 'none'} />
        ))}
      </span>
      {trailing && ' '}
    </>
  );
}

/**
 * The clipboard, for *Copy plan to paste elsewhere* and *Paste a copied plan* (D83).
 *
 * Safari (every browser on an iPhone) lets a page write to the clipboard only straight from a tap.
 * A plan with its photo takes a moment to put together, so the text is handed over as a promise
 * inside a ClipboardItem, which Safari accepts during the tap and fills in when it's ready. Where
 * that isn't supported, plain `writeText` is tried once the text is ready (Chrome and Firefox allow
 * it then). Both resolve false instead of throwing when the browser says no.
 */
export async function copyText(text: Promise<string>): Promise<boolean> {
  const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
  if (!clip) return false;
  if (typeof ClipboardItem !== 'undefined' && clip.write) {
    try {
      await clip.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]);
      return true;
    } catch {
      // Not supported with a promise here, or refused: try plain text below.
    }
  }
  try {
    await clip.writeText(await text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The clipboard's text, or null if the browser won't give it (no permission, or the person
 * dismissed Safari's *Paste* button). Then the app offers a box to paste into by hand.
 */
export async function pastedText(): Promise<string | null> {
  try {
    return (await navigator.clipboard?.readText()) ?? null;
  } catch {
    return null;
  }
}

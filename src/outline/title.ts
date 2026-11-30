/**
 * A plan's name is its heading, the first line of its text ("# Front yard 2026"). Renaming
 * rewrites that line (or adds one at the top when the plan has none), the same as typing it in
 * Edit as text, so the name and the text never disagree.
 */
export function retitle(text: string, title: string): string {
  const name = title.replace(/[\r\n]+/g, ' ').trim();
  const lines = text.split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first >= 0 && lines[first].startsWith('#')) {
    lines[first] = `# ${name}`;
    return lines.join('\n');
  }
  return `# ${name}\n${text}`;
}

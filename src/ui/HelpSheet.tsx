import { TONE_KEY } from '../diagram/layout';
import { TONE_COLORS } from '../diagram/svg';
import { Sheet } from './Sheet';

const KEYS: [string, string][] = [
  ['Tab', 'Plug something into the selected item'],
  ['Enter', 'Add another item next to it (same parent)'],
  ['Ctrl/⌘ + D', 'Duplicate it'],
  ['F2 or double-click', 'Rename it on the diagram'],
  ['← → ↑ ↓', 'Move to what it plugs into, its first item, or the item above/below'],
  ['Space', 'Fold or unfold what is plugged into it'],
  ['Delete', 'Delete it (what was plugged in stays, unplugged)'],
  ['/', 'Find an item'],
  ['Ctrl/⌘ + Z, Shift + Z', 'Undo, redo'],
  ['Esc', 'Deselect or cancel'],
];

const TOUCH: [string, string][] = [
  ['Tap an item', 'Select it: the bar at the bottom plugs in, adds a female or opens its details'],
  ['Tap ⋯ on the bar', 'Everything else: rename, duplicate, move, delete'],
  ['Tap a dashed +', 'Fill that open female or unused socket'],
  ['Pinch', 'Zoom the diagram or the photo'],
];

/** The colors (the same key the diagram shows) and how to work it: keys on a computer, taps on a phone. */
export function HelpSheet({ onClose, keyboard = true }: { onClose: () => void; keyboard?: boolean }) {
  return (
    <Sheet title="Colors and shortcuts" onClose={onClose}>
      <h3>Colors</h3>
      <ul className="legend">
        {TONE_KEY.map(({ tone, long }) => (
          <li key={tone}>
            <span className="swatch" style={{ background: TONE_COLORS[tone].fill, borderColor: TONE_COLORS[tone].stroke }} />
            {long}
          </li>
        ))}
        <li>
          <span className="swatch" style={{ background: TONE_COLORS.unused.fill, borderColor: TONE_COLORS.unused.stroke, borderStyle: 'dashed' }} />
          Dashed +: open female or unused socket ({keyboard ? 'click' : 'tap'} to fill)
        </li>
        <li>
          <span className="swatch line" />
          Dashed purple line: signal (HDMI, BLE, Wi-Fi), not power
        </li>
      </ul>
      <h3>{keyboard ? 'Keyboard (select an item first)' : 'On a phone'}</h3>
      <table className="keys">
        <tbody>
          {(keyboard ? KEYS : TOUCH).map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{keyboard ? <kbd>{k}</kbd> : k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

import { PRESET_MIME } from '../diagram/Diagram';
import { PresetIcon } from './PresetIcon';
import { PRESETS, type Preset, presetById } from '../presets/presets';
import { getFavorites, getRecent } from '../browser/prefs';

interface Props {
  selectedId?: string;
  custom: Preset[];
  onPick: (preset: Preset) => void;
  onClose: () => void;
}

/** Desktop palette: drag a preset onto a socket or item, or click to plug it into the selected item. */
export function Palette({ selectedId, custom, onPick, onClose }: Props) {
  const first = [...new Set([...getFavorites(), ...getRecent()])].map((id) => presetById(id, custom)).filter((p): p is Preset => !!p);
  const list = [...first, ...[...custom, ...PRESETS].filter((p) => !first.includes(p))];
  return (
    <div className="palette" aria-label="Palette">
      <span className="palette-hint">{selectedId ? `Click to plug into ${selectedId}, or drag onto a socket` : 'Drag onto a socket'}</span>
      {list.map((p) => (
        <button
          key={p.id}
          type="button"
          className="pal"
          draggable
          title={p.name}
          aria-label={selectedId ? `Plug ${p.name} into ${selectedId}` : `${p.name} (drag onto a socket)`}
          onDragStart={(e) => {
            e.dataTransfer.setData(PRESET_MIME, p.id);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          onClick={() => selectedId && onPick(p)}
        >
          <span aria-hidden="true">
            <PresetIcon preset={p} size={20} />
          </span>
          {p.name}
        </button>
      ))}
      <button type="button" className="pal-close" aria-label="Hide drag items" title="Hide" onClick={onClose}>
        ✕
      </button>
    </div>
  );
}

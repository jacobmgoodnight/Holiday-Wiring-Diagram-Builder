/**
 * The ⋯ menu in the top bar: everything else you can do with this plan. The common things are
 * at the top; the rest folds into groups (one open at a time), so every option is still here.
 */

/** Close the menu (and any group in it) once an item is chosen. */
const closeMenu = (e: React.MouseEvent) => {
  for (let det = (e.currentTarget as HTMLElement).closest('details'); det; det = det.parentElement?.closest('details') ?? null) det.open = false;
};

export interface AppMenuProps {
  /** Plans can be saved here (items that change saved plans are off when they cannot). */
  canSave: boolean;
  /** Offered when the app has them turned on. */
  gear?: boolean;
  loads?: boolean;
  sync?: boolean;
  /** Copied from last year's plan: "Changes since last year" is offered. */
  copiedFrom?: boolean;
  onRename: () => void;
  onCopy: () => void;
  onShopping: () => void;
  onGear: () => void;
  onLoadCheck: () => void;
  onSync: () => void;
  onInstallSheet: () => void;
  onLabels: () => void;
  onDiagramPrint: () => void;
  onRestore: () => void;
  onChanges: () => void;
  onBackup: () => void;
  /** Pick a backup file to import. */
  onImportBackup: () => void;
  onExportExcel: () => void;
  /** Pick an Excel file to import. */
  onImportExcel: () => void;
  onExportCsv: () => void;
  onExportDevices: () => void;
  /** The plan as an outline, to edit as text. */
  onEditText: () => void;
  onDelete: () => void;
}

export function AppMenu(props: AppMenuProps) {
  return (
    <details className="menu">
      <summary aria-label="More display actions">⋯</summary>
      <div className="menu-list" role="menu">
        <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onRename(); }}>
          Rename this plan…
        </button>
        <button type="button" role="menuitem" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onCopy(); }}>
          Copy for next year…
        </button>
        <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onShopping(); }}>
          Shopping list…
        </button>
        {props.gear && (
          <button
            type="button"
            role="menuitem"
            disabled={!props.canSave}
            onClick={(e) => {
              closeMenu(e);
              props.onGear();
            }}
          >
            Your gear across plans…
          </button>
        )}
        {props.loads && (
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onLoadCheck(); }}>
            Load check…
          </button>
        )}
        {props.sync && (
          <button type="button" role="menuitem" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onSync(); }}>
            Sync with other devices…
          </button>
        )}
        {/* The rest, folded into groups (one open at a time): every option is still here. */}
        <details className="menu-group" name="menu-group">
          <summary>🖨 Print and labels</summary>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onInstallSheet(); }}>
            Install sheet (print or PDF)…
          </button>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onLabels(); }}>
            Labels and zip ties…
          </button>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onDiagramPrint(); }}>
            Print the plan diagram…
          </button>
        </details>
        <details className="menu-group" name="menu-group">
          <summary>🕘 History</summary>
          <button type="button" role="menuitem" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onRestore(); }}>
            Restore points…
          </button>
          {props.copiedFrom && (
            <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onChanges(); }}>
              Changes since last year…
            </button>
          )}
        </details>
        <details className="menu-group" name="menu-group">
          <summary>📁 Backup and files</summary>
          <button type="button" role="menuitem" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onBackup(); }}>
            Back up all displays (JSON)
          </button>
          <button type="button" role="menuitem" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onImportBackup(); }}>
            Import a backup…
          </button>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onExportExcel(); }}>
            Download as Excel (.xlsx)
          </button>
          <button type="button" role="menuitem" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onImportExcel(); }}>
            Import from Excel…
          </button>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onExportCsv(); }}>
            Download items as CSV
          </button>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onExportDevices(); }}>
            Device list for dashboard (JSON)
          </button>
          <button type="button" role="menuitem" onClick={(e) => { closeMenu(e); props.onEditText(); }}>
            Edit as text…
          </button>
        </details>
        <button type="button" role="menuitem" className="danger" disabled={!props.canSave} onClick={(e) => { closeMenu(e); props.onDelete(); }}>
          Delete this display
        </button>
      </div>
    </details>
  );
}

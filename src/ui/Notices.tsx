/**
 * The one notice under the top bar: a new version first, then a backup reminder, then the
 * iPhone "Add to Home Screen" tip. Only one shows at a time.
 */

export type NoticeKind = 'update' | 'backup' | 'ios';

/** Which notice shows, if any (the most important one that applies). */
export function pickNotice(when: { update?: boolean; backup?: boolean; iosTip?: boolean }): NoticeKind | undefined {
  if (when.update) return 'update';
  if (when.backup) return 'backup';
  if (when.iosTip) return 'ios';
  return undefined;
}

export interface NoticesProps {
  /** A new version of the app is ready. */
  update?: boolean;
  /** Plans are only on this device and have not been backed up (or synced) lately. */
  backup?: boolean;
  /** On iPhone in a Safari tab: suggest adding the app to the Home Screen. */
  iosTip?: boolean;
  onReload: () => void;
  onUpdateLater: () => void;
  onBackup: () => void;
  onBackupLater: () => void;
  onIosDone: () => void;
}

export function Notices(props: NoticesProps) {
  const kind = pickNotice(props);
  if (kind === 'update')
    return (
      <div className="notice" role="status">
        <span>A new version of the app is ready.</span>
        <button type="button" className="primary" onClick={props.onReload}>
          Reload
        </button>
        <button type="button" onClick={props.onUpdateLater}>
          Later
        </button>
      </div>
    );
  if (kind === 'backup')
    return (
      <div className="notice" role="status">
        <span>Your plans are only on this device. Back up so nothing is lost if the browser clears its data.</span>
        <button type="button" className="primary" onClick={props.onBackup}>
          Back up now
        </button>
        <button type="button" onClick={props.onBackupLater}>
          Later
        </button>
      </div>
    );
  if (kind === 'ios')
    return (
      <div className="notice" role="status">
        <span>
          On iPhone, add this app to your Home Screen so Safari keeps your plans: tap <b>Share</b>, then <b>Add to Home Screen</b>.
        </span>
        <button type="button" onClick={props.onIosDone}>
          Got it
        </button>
      </div>
    );
  return null;
}

/** A short message at the bottom of the screen, with Undo when the change can be taken back. */
export interface Toast {
  message: string;
  canUndo?: boolean;
  /** A new key replays the message's animation. */
  key: number;
}

export function ToastBar({ toast, onUndo }: { toast: Toast; onUndo: () => void }) {
  return (
    <div className="toast" role="status">
      <span>{toast.message}</span>
      {toast.canUndo && (
        <button type="button" onClick={onUndo}>
          Undo
        </button>
      )}
    </div>
  );
}

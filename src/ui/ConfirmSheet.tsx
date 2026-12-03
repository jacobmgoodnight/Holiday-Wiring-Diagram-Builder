import { Sheet } from './Sheet';

/**
 * A question waiting for an answer (the browser's confirm() is unavailable in some viewers and
 * jarring on phones); `resolve` gets the answer.
 */
export interface ConfirmAsk {
  title: string;
  message: string;
  /** The label of the button that goes ahead ("Delete", "Replace"). */
  confirm: string;
  resolve: (ok: boolean) => void;
}

/** Ask in the page: Cancel (or closing the sheet) answers no. */
export function ConfirmSheet({ ask, onDone }: { ask: ConfirmAsk; onDone: () => void }) {
  const answer = (ok: boolean) => {
    ask.resolve(ok);
    onDone();
  };
  return (
    <Sheet title={ask.title} onClose={() => answer(false)}>
      <p>{ask.message}</p>
      <div className="row confirm-row">
        <button type="button" onClick={() => answer(false)}>
          Cancel
        </button>
        <button type="button" className="danger-solid" onClick={() => answer(true)}>
          {ask.confirm}
        </button>
      </div>
    </Sheet>
  );
}

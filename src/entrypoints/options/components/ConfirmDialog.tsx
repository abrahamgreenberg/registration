import { type ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BTN, BTN_DANGER, BTN_PRIMARY } from './styles';

type Props = {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  /** "danger" for something that cannot be undone. */
  tone?: 'danger' | 'normal';
  busy?: boolean;
  /** Shown inside the popup, e.g. when the action failed. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * A small popup that asks before something that is hard to undo. It is a real
 * modal dialog: the page behind it is inert, Tab stays inside, and Escape
 * cancels. Focus starts on Cancel, so Enter never confirms by accident.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  tone = 'danger',
  busy = false,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  // Drawn in the page body so no card, fade or overflow can affect it. It
  // carries the theme itself because it sits outside the app's wrapper.
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="app-light m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-0 text-[var(--run-text)] shadow-2xl backdrop:bg-black/40"
    >
      <div className="p-5">
        <h2
          id={titleId}
          className="m-0 font-[family-name:var(--font-heading)] text-lg font-semibold"
        >
          {title}
        </h2>
        <div id={bodyId} className="mt-2 text-sm text-[var(--run-muted)]">
          {children}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[var(--run-alert)]">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            // biome-ignore lint/a11y/noAutofocus: the safe choice takes focus in a confirmation popup
            autoFocus
            onClick={onCancel}
            disabled={busy}
            className={BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={tone === 'danger' ? BTN_DANGER : BTN_PRIMARY}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

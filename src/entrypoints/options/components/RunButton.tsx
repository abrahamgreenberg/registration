import { Play } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { type RunStatus, runButtonFor } from '../../../core/runView';
import { sendMessage } from '../../../messaging/protocol';
import { friendlyMessage } from '../../../ui/runView';
import { ConfirmDialog } from './ConfirmDialog';
import { openPanel, primeWindowId } from './panelOpen';
import { BTN, BTN_PRIMARY } from './styles';

const UNREACHABLE =
  "Can't reach the extension. Reload it from chrome://extensions.";
const PANEL_FAILED = "Couldn't open the panel. Try clicking again.";

/**
 * Starts (or resumes, or replaces) a cycle's run and opens the panel. `start`
 * must be called as the first statement of a click handler so the panel may
 * open. It resolves to an error message, or null when it worked.
 */
export function useRunStarter(cycleId: string) {
  useEffect(primeWindowId, []);
  const start = (restart: boolean): Promise<string | null> => {
    const opened = openPanel();
    return (async () => {
      let message: string | null = null;
      try {
        const result = await sendMessage('startRun', {
          cycleId,
          ...(restart ? { restart: true } : {}),
        });
        if (!result.ok) message = friendlyMessage(result);
      } catch {
        message = UNREACHABLE;
      }
      if (message === null && opened === null) return PANEL_FAILED;
      if (opened !== null) {
        try {
          await opened;
        } catch (e) {
          console.warn('sidePanel.open failed', e);
          return message ?? PANEL_FAILED;
        }
      }
      return message;
    })();
  };
  return start;
}

type Props = {
  cycleId: string;
  planSize: number;
  status: RunStatus;
  names: Record<string, string>;
  /** Why a new run cannot start yet (checklist unfinished); omit when ready. */
  notReadyReason?: string;
};

/** Start, Resume or View last run for one cycle. */
export function RunButton({
  cycleId,
  planSize,
  status,
  names,
  notReadyReason,
}: Props) {
  const spec = runButtonFor(status, planSize, cycleId, names, notReadyReason);
  const start = useRunStarter(cycleId);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const reasonId = useId();

  const onClick = () => {
    // Starting would throw a run away: ask first (the dialog's button starts).
    if (spec.replaces !== null) {
      setConfirming(true);
      return;
    }
    // First statement: no await may come before the panel opens.
    const done = start(false);
    setError(null);
    void done.then(setError);
  };

  return (
    <div className="relative flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={!spec.enabled}
        onClick={onClick}
        title={spec.reason ?? 'Open the run panel'}
        aria-describedby={spec.reason ? reasonId : undefined}
        className={spec.label === 'Start run' ? BTN_PRIMARY : BTN}
      >
        {spec.label === 'Start run' || spec.label === 'Resume run' ? (
          <Play aria-hidden="true" className="h-4 w-4" />
        ) : null}
        {spec.label}
      </button>
      {spec.reason && (
        <p
          id={reasonId}
          className="m-0 max-w-[16rem] text-right text-xs text-[var(--run-muted)]"
        >
          {spec.reason}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="m-0 max-w-[16rem] text-right text-sm text-[var(--run-alert)]"
        >
          {error}
        </p>
      )}
      {confirming && spec.replaces !== null && (
        <ReplaceRunConfirm
          cycleId={cycleId}
          title="Replace the run?"
          confirmLabel="Start run"
          body={spec.replaces}
          onDone={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

/**
 * A popup asking before a run is replaced (Start over, or Start run while
 * another run is going). Confirming starts a fresh run and opens the panel.
 */
export function ReplaceRunConfirm({
  cycleId,
  title,
  confirmLabel,
  body,
  onDone,
}: {
  cycleId: string;
  title: string;
  confirmLabel: string;
  body: string;
  /** Called when it worked, or when the person cancels. */
  onDone: () => void;
}) {
  const start = useRunStarter(cycleId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = () => {
    // First statement: no await may come before the panel opens.
    const done = start(true);
    setBusy(true);
    setError(null);
    void done.then((message) => {
      setBusy(false);
      if (message === null) onDone();
      else setError(message);
    });
  };

  return (
    <ConfirmDialog
      title={title}
      confirmLabel={confirmLabel}
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={onDone}
    >
      {body}
    </ConfirmDialog>
  );
}

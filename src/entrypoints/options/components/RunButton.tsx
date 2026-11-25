import { Play } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import {
  type OtherRun,
  type RunInfo,
  runButtonFor,
} from '../../../core/runView';
import { sendMessage } from '../../../messaging/protocol';
import { friendlyMessage } from '../../../ui/runView';
import { ConfirmDialog } from './ConfirmDialog';
import { openPanel, primeWindowId } from './panelOpen';
import { BTN, BTN_PRIMARY } from './styles';

const UNREACHABLE =
  "Can't reach the extension. Reload it from chrome://extensions.";
const PANEL_FAILED = "Couldn't open the panel. Try clicking again.";

/** Removes a cycle's run through the service worker; throws if it cannot. */
export async function discardRunFor(cycleId: string): Promise<void> {
  let result: Awaited<ReturnType<typeof sendMessage<'discardRun'>>>;
  try {
    result = await sendMessage('discardRun', { cycleId });
  } catch {
    throw new Error(UNREACHABLE);
  }
  if (!result.ok) throw new Error(friendlyMessage(result));
}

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
  info: RunInfo | undefined;
  activeCycleId: string | null;
  other?: OtherRun;
  /** Why a new run cannot start yet (checklist unfinished); omit when ready. */
  notReadyReason?: string;
};

/** Start, Resume or View last run for one cycle. */
export function RunButton({
  cycleId,
  planSize,
  info,
  activeCycleId,
  other,
  notReadyReason,
}: Props) {
  const spec = runButtonFor(
    info,
    planSize,
    activeCycleId,
    cycleId,
    other,
    notReadyReason,
  );
  const start = useRunStarter(cycleId);
  const [error, setError] = useState<string | null>(null);
  const reasonId = useId();

  const onClick = () => {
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
    </div>
  );
}

/**
 * The popup shown after Start over is chosen from a menu. Confirming starts a
 * fresh run and opens the panel.
 */
export function StartOverConfirm({
  cycleId,
  running,
  onDone,
}: {
  cycleId: string;
  /** True when the run being replaced is still in progress. */
  running: boolean;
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
      title={running ? 'Replace the run in progress?' : 'Replace the last run?'}
      confirmLabel="Start over"
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={onDone}
    >
      {running
        ? 'Everything recorded in this run is lost and a fresh run begins at the first course.'
        : 'The last run is replaced by a fresh one that begins at the first course.'}
    </ConfirmDialog>
  );
}

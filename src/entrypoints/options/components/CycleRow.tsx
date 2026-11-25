import {
  ArrowRight,
  Copy,
  Eraser,
  FlaskConical,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { CycleStatus } from '../../../core/cycleStatus';
import { KIND_INFO } from '../../../core/kinds';
import { notReadyReason, readiness } from '../../../core/readiness';
import {
  type OtherRun,
  type RunInfo,
  runButtonFor,
} from '../../../core/runView';
import type { Cycle, Plan } from '../../../core/schema';
import { formatOpens } from '../../../core/time';
import { ConfirmDialog } from './ConfirmDialog';
import { startDryRun } from './dryRunLauncher';
import { KebabMenu, type MenuItem } from './KebabMenu';
import { KindIcon } from './KindBadge';
import { RunButton, StartOverConfirm } from './RunButton';
import { RunChip } from './RunChip';
import { StatusChip } from './StatusChip';
import { BTN, CARD } from './styles';

function zoneName(iso: string, timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    })
      .formatToParts(new Date(iso))
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

function attemptLabel(count: number): string {
  if (count === 0) return 'No courses yet';
  return count === 1 ? '1 course' : `${count} courses`;
}

type Props = {
  cycle: Cycle;
  plan: Plan;
  status: CycleStatus;
  onOpen: () => void;
  onDuplicate: () => Promise<unknown>;
  onDelete: () => Promise<unknown>;
  /** The run record for this cycle, if there is one. */
  runInfo?: RunInfo;
  activeCycleId: string | null;
  other?: OtherRun;
  /** Removes this cycle's run. Should reject if it cannot. */
  onRemoveRun: () => Promise<unknown>;
};

type Pending = 'delete' | 'removeRun' | 'startOver' | null;

export function CycleRow({
  cycle,
  plan,
  status,
  onOpen,
  onDuplicate,
  onDelete,
  runInfo,
  activeCycleId,
  other,
  onRemoveRun,
}: Props) {
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const steps = readiness(cycle, plan);
  const blockedReason = notReadyReason(steps);
  const startOver = runButtonFor(
    runInfo,
    plan.attempts.length,
    activeCycleId,
    cycle.id,
    other,
    blockedReason,
  ).startOver;

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(
        `Couldn't ${label}: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const menu: MenuItem[] = [
    {
      label: 'Try a dry run',
      hint: 'Rehearse in the side panel. Nothing is saved.',
      icon: <FlaskConical className="h-4 w-4" />,
      disabled: plan.attempts.length === 0,
      onSelect: () => {
        // First statement, so the side panel is allowed to open.
        const opened = startDryRun(cycle.id);
        opened.catch((e: unknown) =>
          setError(e instanceof Error ? e.message : String(e)),
        );
      },
    },
    {
      label: 'Duplicate',
      hint: 'Make a copy with the same courses.',
      icon: <Copy className="h-4 w-4" />,
      onSelect: () => void run('duplicate', onDuplicate),
    },
    ...(runInfo && startOver
      ? [
          {
            label: 'Start over',
            hint: startOver.enabled
              ? runInfo.status === 'running'
                ? 'Replace the run in progress with a new one.'
                : 'Replace the last run with a new one.'
              : startOver.reason,
            icon: <RotateCcw className="h-4 w-4" />,
            disabled: !startOver.enabled,
            onSelect: () => setPending('startOver'),
          },
        ]
      : []),
    ...(runInfo
      ? [
          {
            label: 'Remove run',
            hint: 'Forget the run record. The courses stay.',
            icon: <Eraser className="h-4 w-4" />,
            onSelect: () => setPending('removeRun'),
          },
        ]
      : []),
    {
      label: 'Delete cycle',
      hint: runInfo ? 'Also removes its run.' : 'Removes it and its courses.',
      icon: <Trash2 className="h-4 w-4" />,
      danger: true,
      onSelect: () => setPending('delete'),
    },
  ];

  return (
    // Clicking the card (outside its buttons) opens it. Keyboard users have the
    // Open button, so the card itself needs no key handler.
    // biome-ignore lint/a11y/useKeyWithClickEvents: the Open button covers the keyboard
    <li
      onClick={(e) => {
        if (
          !(e.target as HTMLElement).closest(
            'button, input, a, [role=menu], dialog',
          )
        )
          onOpen();
      }}
      className={`${CARD} relative cursor-pointer p-4 hover:border-[var(--run-line-strong)] ${
        status === 'past' ? 'opacity-70' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span
          title={KIND_INFO[cycle.kind].short}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--run-accent-bg)] text-[var(--run-accent)]"
        >
          <KindIcon kind={cycle.kind} className="h-5 w-5" />
          <span className="sr-only">{KIND_INFO[cycle.kind].label}</span>
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="m-0 truncate text-lg font-semibold">{cycle.name}</h2>
            <StatusChip status={status} />
            <RunChip info={runInfo} />
          </div>
          <p className="mt-0.5 text-sm text-[var(--run-muted)]">
            {KIND_INFO[cycle.kind].label} · opens{' '}
            {formatOpens(cycle.opensAt, cycle.timeZone)}{' '}
            <span title={cycle.timeZone}>
              {zoneName(cycle.opensAt, cycle.timeZone)}
            </span>{' '}
            · {attemptLabel(plan.attempts.length)}
            {status !== 'past' && plan.attempts.length > 0 && (
              <>
                {' '}
                · {steps.doneCount} of {steps.items.length} steps done
              </>
            )}
          </p>
        </div>

        <div className="ml-auto flex items-start gap-2">
          <RunButton
            cycleId={cycle.id}
            planSize={plan.attempts.length}
            info={runInfo}
            activeCycleId={activeCycleId}
            other={other}
            notReadyReason={blockedReason}
          />
          <button
            type="button"
            onClick={onOpen}
            title="Open this cycle to edit its courses and checklist"
            className={BTN}
          >
            Open
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
          <KebabMenu label={`More actions for ${cycle.name}`} items={menu} />
        </div>
      </div>

      {pending === 'startOver' && (
        <StartOverConfirm
          cycleId={cycle.id}
          running={runInfo?.status === 'running'}
          onDone={() => setPending(null)}
        />
      )}
      {(pending === 'delete' || pending === 'removeRun') && (
        <ConfirmDialog
          title={
            pending === 'delete' ? 'Delete this cycle?' : 'Remove this run?'
          }
          confirmLabel={pending === 'delete' ? 'Delete' : 'Remove run'}
          busy={busy}
          onConfirm={() =>
            void (pending === 'delete'
              ? run('delete', onDelete)
              : run('remove the run', onRemoveRun))
          }
          onCancel={() => setPending(null)}
        >
          {pending === 'delete'
            ? `“${cycle.name}” and its courses will be deleted.${
                runInfo ? ' Its run is removed too.' : ''
              }`
            : 'The run record is forgotten. The cycle and its courses stay.'}
        </ConfirmDialog>
      )}
      {error && (
        <p
          role="alert"
          className="relative z-10 mt-2 text-sm text-[var(--run-alert)]"
        >
          {error}
        </p>
      )}
    </li>
  );
}

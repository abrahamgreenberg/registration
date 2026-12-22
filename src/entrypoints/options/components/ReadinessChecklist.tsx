import {
  Circle,
  CircleAlert,
  CircleCheck,
  FlaskConical,
  ListChecks,
} from 'lucide-react';
import { useId, useState } from 'react';
import { type ChecklistItem, readiness } from '../../../core/readiness';
import type { Cycle, Plan } from '../../../core/schema';
import { InfoTip } from './InfoTip';
import { BTN, CARD, LABEL, RING } from './styles';

type Props = {
  cycle: Cycle;
  plan: Plan;
  /** Saves a tick. Rejects with an Error if it could not be saved. */
  onTick: (id: 'courses' | 'reminders', value: boolean) => Promise<void>;
  /** Opens the dry run in the side panel. Rejects with an Error on failure. */
  onDryRun: () => Promise<void>;
};

function ManualItem({
  item,
  onChange,
}: {
  item: ChecklistItem;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  const blocked = item.blockedReason !== undefined;
  return (
    <li className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={item.done}
        disabled={blocked}
        aria-describedby={`${id}-help`}
        onChange={(e) => onChange(e.target.checked)}
        className={`mt-1 h-4 w-4 accent-[var(--run-accent)] ${RING}`}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">
          {item.label}
        </label>
        <p id={`${id}-help`} className="text-xs text-[var(--run-muted)]">
          {item.blockedReason ?? item.help}
        </p>
      </div>
    </li>
  );
}

/** "Is this cycle ready?" Three steps, then ready or not ready. */
export function ReadinessChecklist({ cycle, plan, onTick, onDryRun }: Props) {
  const result = readiness(cycle, plan);
  const [error, setError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);
  const dry = result.items.find((i) => i.id === 'dryRun');
  const left = result.items.length - result.doneCount;

  const tick = async (id: 'courses' | 'reminders', value: boolean) => {
    try {
      await onTick(id, value);
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const launch = () => {
    // First statement, so the side panel is allowed to open.
    const opened = onDryRun();
    setLaunching(true);
    setError(null);
    opened.then(
      () => setLaunching(false),
      (e: unknown) => {
        setLaunching(false);
        setError(e instanceof Error ? e.message : String(e));
      },
    );
  };

  return (
    <section
      aria-label="Ready for registration day"
      data-tour="checklist"
      className={`${CARD} p-4`}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ListChecks
          aria-hidden="true"
          className="h-5 w-5 text-[var(--run-accent)]"
        />
        <h2 className={`${LABEL} m-0`}>Ready for registration day?</h2>
        <InfoTip term="ready">
          <strong>Ready</strong> is a checklist for you. It does not change what
          the extension does: you can start a run at any time. Tick the steps
          you have done; the dry run ticks itself once you have rehearsed the
          whole list.
        </InfoTip>
        <span
          className={`ml-auto inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            result.ready
              ? 'border-[var(--run-ok)] bg-[var(--run-ok-bg)] text-[var(--run-ok)]'
              : 'border-[var(--run-wait)] bg-[var(--run-wait-bg)] text-[var(--run-wait)]'
          }`}
        >
          {result.ready ? (
            <CircleCheck aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          {result.ready ? 'Ready' : 'Not ready'} · {result.doneCount} of{' '}
          {result.items.length}
        </span>
      </header>

      <ul className="mt-3 flex flex-col gap-3 p-0">
        {result.items.map((item) =>
          item.manual ? (
            <ManualItem
              key={item.id}
              item={item}
              onChange={(value) =>
                tick(item.id as 'courses' | 'reminders', value)
              }
            />
          ) : (
            <li key={item.id} className="flex items-start gap-3">
              {item.done ? (
                <CircleCheck
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--run-ok)]"
                />
              ) : (
                <Circle
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--run-line-strong)]"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {item.label}
                  <span className="sr-only">
                    {item.done ? ' (done)' : ' (not done)'}
                  </span>
                </p>
                <p className="text-xs text-[var(--run-muted)]">{item.help}</p>
                {item.note && (
                  <p className="mt-0.5 text-xs font-medium text-[var(--run-wait)]">
                    {item.note}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={launch}
                data-tour="dry-run"
                disabled={launching || plan.attempts.length === 0}
                title={
                  plan.attempts.length === 0
                    ? 'Add a course first'
                    : 'Opens the side panel. Nothing is saved except that you did it.'
                }
                className={`${BTN} shrink-0`}
              >
                <FlaskConical aria-hidden="true" className="h-4 w-4" />
                {dry?.done ? 'Run it again' : 'Try a dry run'}
              </button>
            </li>
          ),
        )}
      </ul>

      <p role="status" className="mt-3 text-xs text-[var(--run-muted)]">
        {result.ready
          ? 'Everything is done. You are ready.'
          : left === 1
            ? '1 step left before this cycle is ready.'
            : `${left} steps left before this cycle is ready.`}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-[var(--run-alert)]">
          {error}
        </p>
      )}
    </section>
  );
}

import { Check, Clock, SkipForward, X } from 'lucide-react';
import type { Outcome } from '../../../core/engine';
import { Kbd } from '../../../ui/components/Kbd';
import { ChangeShortcutsButton } from '../../../ui/components/ShortcutsList';
import { useShortcuts } from '../../../ui/hooks/useShortcuts';
import { OUTCOME_NAMES } from '../../../ui/runView';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

const LOOK: Record<Outcome, { Icon: typeof Check; cls: string }> = {
  R: {
    Icon: Check,
    cls: 'border-[var(--run-ok)] bg-[var(--run-ok-bg)] text-[var(--run-ok)]',
  },
  W: {
    Icon: Clock,
    cls: 'border-[var(--run-wait)] bg-[var(--run-wait-bg)] text-[var(--run-wait)]',
  },
  F: {
    Icon: X,
    cls: 'border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]',
  },
  X: {
    Icon: SkipForward,
    cls: 'border-dashed border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]',
  },
};

/** The global-shortcut command behind each outcome. Skip has none. */
const COMMAND: Partial<Record<Outcome, string>> = {
  R: 'mark-registered',
  W: 'mark-waitlisted',
  F: 'mark-full',
};

/** "Registered: drops A and B." becomes "Drops A and B." (the name is on the button). */
export function describeLine(line: string): string {
  const text = line.replace(/^[A-Za-z]+:\s*/, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Props = {
  disabled: boolean;
  onApply: (outcome: Outcome) => void;
  onUndo: () => void;
  steps: number;
  /** After the run has finished only Undo is offered. */
  undoOnly?: boolean;
  /** What each outcome would do to the next course; shown on its button. */
  lines?: Record<Outcome, string>;
};

/**
 * One button per outcome: its name, what it will do, its panel key and its
 * Chrome shortcut. Undo and the shortcut settings sit underneath.
 */
export function OutcomeButtons({
  disabled,
  onApply,
  onUndo,
  steps,
  undoOnly = false,
  lines,
}: Props) {
  const shortcuts = useShortcuts();
  return (
    <section aria-label="Outcome" className="flex flex-col gap-2">
      <div className={`flex flex-col gap-2 ${undoOnly ? 'hidden' : ''}`}>
        {(['R', 'W', 'F', 'X'] as const).map((o) => {
          const { Icon, cls } = LOOK[o];
          const command = COMMAND[o];
          const chrome = shortcuts?.find((r) => r.name === command)?.keys;
          const what = lines ? describeLine(lines[o]) : null;
          return (
            <button
              key={o}
              type="button"
              disabled={disabled}
              onClick={() => onApply(o)}
              className={`flex min-h-12 flex-col gap-0.5 rounded-lg border-2 px-3 py-1.5 text-left text-sm disabled:opacity-40 ${cls} ${RING}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                {OUTCOME_NAMES[o]}
                <span className="ml-auto flex items-center gap-2">
                  {command && (
                    <span className="text-[11px] font-medium opacity-90">
                      <span className="sr-only">Chrome shortcut </span>
                      {chrome ?? 'No shortcut'}
                    </span>
                  )}
                  <Kbd tone="panel">{o}</Kbd>
                </span>
              </span>
              {what && (
                <span className="pl-6 text-xs font-normal opacity-90">
                  {what}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={steps === 0}
          className={`flex min-h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--run-line)] bg-[var(--run-card)] px-3 text-sm font-medium text-[var(--run-muted)] disabled:opacity-40 ${RING}`}
        >
          Undo <Kbd tone="panel">U</Kbd>
          <span aria-hidden="true">·</span>
          {steps === 1 ? '1 step' : `${steps} steps`}
        </button>
        <ChangeShortcutsButton compact />
      </div>
    </section>
  );
}

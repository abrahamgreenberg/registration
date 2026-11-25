import { CircleAlert, CircleCheck, CircleDashed, History } from 'lucide-react';
import type { CycleStatus } from '../../../core/cycleStatus';
import { InfoTip } from './InfoTip';

const CHIPS: Record<
  CycleStatus,
  { label: string; hint: string; Icon: typeof History; className: string }
> = {
  ready: {
    label: 'Ready',
    hint: 'Every step of the checklist is done, so you can start a run.',
    Icon: CircleCheck,
    className:
      'border-[var(--run-ok)] bg-[var(--run-ok-bg)] text-[var(--run-ok)]',
  },
  draft: {
    label: 'Not ready',
    hint: 'The checklist is not finished, so a run cannot be started yet. Open the cycle to see what is left.',
    Icon: CircleAlert,
    className:
      'border-[var(--run-wait)] bg-[var(--run-wait-bg)] text-[var(--run-wait)]',
  },
  empty: {
    label: 'Empty',
    hint: 'No courses yet.',
    Icon: CircleDashed,
    className:
      'border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]',
  },
  past: {
    label: 'Past',
    hint: 'This cycle has already opened.',
    Icon: History,
    className:
      'border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]',
  },
};

export function StatusChip({ status }: { status: CycleStatus }) {
  const { label, hint, Icon, className } = CHIPS[status];
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}
      >
        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
        {label}
      </span>
      <InfoTip term={`the “${label}” status`}>{hint}</InfoTip>
    </span>
  );
}

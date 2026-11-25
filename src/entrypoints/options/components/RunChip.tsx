import { History, Play } from 'lucide-react';
import { type RunInfo, runChipFor } from '../../../core/runView';

/** "Run in progress" (blue) or "Ran Nov 24" (grey); nothing without a run. */
export function RunChip({ info }: { info: RunInfo | undefined }) {
  const chip = runChipFor(info, Date.now());
  if (!chip) return null;
  const blue = chip.tone === 'blue';
  const Icon = blue ? Play : History;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        blue
          ? 'border-[var(--run-accent)] bg-[var(--run-accent-bg)] text-[var(--run-accent)]'
          : 'border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]'
      }`}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      {chip.label}
    </span>
  );
}

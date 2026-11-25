import { ArrowLeft, FlaskConical } from 'lucide-react';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

/**
 * Shown at the top of the panel during a dry run. The run underneath works
 * exactly like a real one; this says it is practice and offers the way out.
 */
export function DryBanner({
  hasRun,
  onLeave,
}: {
  /** A real run is in progress behind the practice. */
  hasRun: boolean;
  onLeave: () => void;
}) {
  return (
    <section
      aria-label="Dry run"
      className="flex flex-col gap-2 rounded-xl border-2 border-dashed border-[var(--run-wait)] bg-[var(--run-wait-bg)] p-3 text-[var(--run-wait)]"
    >
      <p className="m-0 flex items-center gap-2 text-sm font-semibold">
        <FlaskConical aria-hidden="true" className="h-4 w-4 shrink-0" />
        Dry run: practice only
      </p>
      <p className="m-0 text-xs">
        It works like a real run, including copying and your shortcuts, but
        nothing is saved. Your real runs are not touched.
      </p>
      <button
        type="button"
        onClick={onLeave}
        className={`inline-flex min-h-10 w-fit items-center gap-2 rounded-md border border-[var(--run-wait)] bg-[var(--run-card)] px-3 text-sm font-medium text-[var(--run-text)] ${RING}`}
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {hasRun ? 'Leave dry run, back to your run' : 'Leave dry run'}
      </button>
    </section>
  );
}

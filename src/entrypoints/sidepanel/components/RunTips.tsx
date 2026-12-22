import { Lightbulb } from 'lucide-react';
import { Kbd } from '../../../ui/components/Kbd';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

/**
 * How a run works, shown once on the first run after a fresh install (part of
 * the walkthrough). Dismissed for good with "Got it".
 */
export function RunTips({ onDone }: { onDone: () => void }) {
  return (
    <section
      aria-labelledby="run-tips-heading"
      className="rounded-xl border border-[var(--run-accent)] bg-[var(--run-card)] p-4 text-sm"
    >
      <h2
        id="run-tips-heading"
        className="m-0 flex items-center gap-2 text-sm font-semibold"
      >
        <Lightbulb
          aria-hidden="true"
          className="h-4 w-4 text-[var(--run-accent)]"
        />
        How a run works
      </h2>
      <ol className="m-0 mt-2 flex list-decimal flex-col gap-1 pl-5 text-[var(--run-muted)]">
        <li>
          <strong className="text-[var(--run-text)]">Copy</strong> the CRN below
          (or press <Kbd tone="panel">C</Kbd>).
        </li>
        <li>
          <strong className="text-[var(--run-text)]">Paste</strong> it into your
          school's registration page.
        </li>
        <li>
          <strong className="text-[var(--run-text)]">Press</strong> what the
          site said: Registered, Waitlisted or Full. Copilot picks what to try
          next and copies it for you.
        </li>
      </ol>
      <button
        type="button"
        onClick={onDone}
        className={`mt-3 min-h-9 rounded-md border border-[var(--run-line)] bg-[var(--run-card-2)] px-3 text-sm font-medium ${RING}`}
      >
        Got it
      </button>
    </section>
  );
}

import { Copy } from 'lucide-react';
import type { Attempt } from '../../../core/schema';
import { Kbd } from '../../../ui/components/Kbd';
import { useShortcuts } from '../../../ui/hooks/useShortcuts';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

type Props = {
  attempt: Attempt;
  label: string;
  group: { name: string; colorIndex: number } | null;
  copied: boolean;
  onCopy: () => void;
  /** A dry run: the CRN is shown but cannot be copied. */
  practice?: boolean;
};

export function NextUpCard({
  attempt,
  label,
  group,
  copied,
  onCopy,
  practice = false,
}: Props) {
  const chrome = useShortcuts()?.find((r) => r.name === 'copy-next')?.keys;
  return (
    <section
      aria-label="Next up"
      className="rounded-xl border-2 border-[var(--run-accent)] bg-[var(--run-card)] p-4"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--run-accent)]">
        Next up
      </p>
      <h2 className="mt-1 text-lg font-semibold">{label}</h2>
      {attempt.title !== '' && (
        <p className="text-sm text-[var(--run-muted)]">{attempt.title}</p>
      )}
      {group && (
        <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-[var(--run-line)] px-2 py-0.5 text-xs">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-white/40"
            style={{ background: `var(--group-${group.colorIndex})` }}
          />
          {group.name}
        </p>
      )}

      {practice ? (
        <p className="mt-3 block w-full rounded-lg bg-[var(--run-card-2)] px-3 py-2 text-center font-[family-name:var(--font-mono)] text-[48px] font-semibold leading-none tracking-wider">
          <span className="sr-only">CRN </span>
          {attempt.crn}
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={onCopy}
            title="Copy this CRN"
            aria-label={`Copy CRN ${attempt.crn}`}
            className={`mt-3 block w-full rounded-lg bg-[var(--run-card-2)] px-3 py-2 text-center font-[family-name:var(--font-mono)] text-[48px] font-semibold leading-none tracking-wider ${RING}`}
          >
            {attempt.crn}
          </button>
          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onCopy}
              className={`inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--run-line)] bg-[var(--run-card-2)] px-3 text-sm font-medium ${RING}`}
            >
              <Copy aria-hidden="true" className="h-4 w-4" />
              Copy <Kbd tone="panel">C</Kbd>
              {chrome && (
                <span className="text-[11px] text-[var(--run-muted)]">
                  <span className="sr-only">Chrome shortcut </span>
                  {chrome}
                </span>
              )}
            </button>
            <span
              aria-hidden="true"
              className={`text-sm font-medium text-[var(--run-ok)] ${copied ? '' : 'invisible'}`}
            >
              ✓ Copied
            </span>
          </div>
        </>
      )}
    </section>
  );
}

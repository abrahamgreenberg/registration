import { useState } from 'react';
import type { SummarySection } from '../../../ui/runView';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

type Props = {
  title: string;
  sections: SummarySection[];
  onDone: () => Promise<void>;
  doneLabel?: string;
  savedText?: string;
};

export function SummaryCard({
  title,
  sections,
  onDone,
  doneLabel = 'Done',
  savedText = '✓ Run saved. Open a cycle and press Start run to begin another.',
}: Props) {
  const [finished, setFinished] = useState(false);
  return (
    <section
      aria-label="Summary"
      className="rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      {sections.length === 0 && (
        <p className="mt-2 text-sm text-[var(--run-muted)]">
          Nothing was recorded.
        </p>
      )}
      <div className="mt-3 flex flex-col gap-3">
        {sections.map((section) => (
          <div
            key={section.key}
            className={
              section.urgent
                ? 'rounded-lg border-2 border-[var(--run-wait)] bg-[var(--run-wait-bg)] p-3'
                : ''
            }
          >
            <h3
              className={`text-xs font-semibold uppercase tracking-wide ${
                section.urgent
                  ? 'text-[var(--run-wait)]'
                  : 'text-[var(--run-muted)]'
              }`}
            >
              {section.title}
            </h3>
            <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0 text-sm">
              {section.items.map((item) => (
                <li key={item.crn + item.label}>
                  {item.label}
                  {item.note && (
                    <span className="text-[var(--run-muted)]">
                      {' '}
                      · {item.note}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {finished ? (
        <p className="mt-4 text-sm text-[var(--run-ok)]">{savedText}</p>
      ) : (
        <button
          type="button"
          onClick={async () => {
            await onDone();
            setFinished(true);
          }}
          className={`mt-4 min-h-10 rounded-md border border-[var(--run-line)] bg-[var(--run-card-2)] px-4 text-sm font-medium ${RING}`}
        >
          {doneLabel}
        </button>
      )}
    </section>
  );
}

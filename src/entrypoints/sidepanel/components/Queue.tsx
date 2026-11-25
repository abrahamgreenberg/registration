import {
  ArrowRight,
  Ban,
  Check,
  Circle,
  Clock,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { QueueKind, QueueRow } from '../../../ui/runView';

const CHIP: Record<QueueKind, { Icon: typeof Check; cls: string }> = {
  next: {
    Icon: ArrowRight,
    cls: 'border-2 border-[var(--run-accent)] text-[var(--run-accent)]',
  },
  open: {
    Icon: Circle,
    cls: 'border border-[var(--run-line)] text-[var(--run-muted)]',
  },
  registered: {
    Icon: Check,
    cls: 'border border-[var(--run-ok)] bg-[var(--run-ok-bg)] text-[var(--run-ok)]',
  },
  waitlisted: {
    Icon: Clock,
    cls: 'border border-[var(--run-wait)] bg-[var(--run-wait-bg)] text-[var(--run-wait)]',
  },
  full: {
    Icon: X,
    cls: 'border border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]',
  },
  skipped: {
    Icon: SkipForward,
    cls: 'border border-dashed border-[var(--run-grey)] bg-[var(--run-grey-bg)] text-[var(--run-grey)]',
  },
  retired: {
    Icon: Ban,
    cls: 'border border-[var(--run-line)] text-[var(--run-muted)]',
  },
};

export function Queue({
  rows,
  nextId,
}: {
  rows: QueueRow[];
  nextId: string | null;
}) {
  const box = useRef<HTMLOListElement>(null);

  // Keep the next row visible inside the queue's own scroll area, without
  // moving the rest of the panel (the buttons stay where they are).
  useEffect(() => {
    const list = box.current;
    if (!list || nextId === null) return;
    const row = list.querySelector<HTMLElement>(
      `[data-queue-id="${CSS.escape(nextId)}"]`,
    );
    if (!row) return;
    const top = row.offsetTop - list.offsetTop;
    const bottom = top + row.offsetHeight;
    let target: number | null = null;
    if (top < list.scrollTop) target = top - 8;
    else if (bottom > list.scrollTop + list.clientHeight) {
      target = bottom - list.clientHeight + 8;
    }
    if (target === null) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({
      top: Math.max(0, target),
      behavior: calm ? 'auto' : 'smooth',
    });
  }, [nextId]);

  return (
    <section aria-label="Queue" className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--run-muted)]">
        Queue
      </h2>
      <ol
        ref={box}
        className="relative m-0 flex max-h-80 list-none flex-col gap-1.5 overflow-y-auto p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {rows.map((row) => {
          const { Icon, cls } = CHIP[row.kind];
          const dropped = row.kind === 'retired';
          return (
            <li
              key={row.id}
              data-queue-id={row.id}
              aria-current={row.kind === 'next' ? 'step' : undefined}
              className={`rounded-lg border bg-[var(--run-card)] px-3 py-2 ${
                row.kind === 'next'
                  ? 'border-2 border-[var(--run-accent)]'
                  : row.release
                    ? 'border-[var(--run-wait)]'
                    : 'border-[var(--run-line)]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-5 shrink-0 text-right font-[family-name:var(--font-mono)] text-xs text-[var(--run-muted)]">
                  {row.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-sm font-medium ${
                      dropped ? 'text-[var(--run-muted)] line-through' : ''
                    }`}
                  >
                    {row.label}
                  </p>
                  {row.droppedBy && (
                    <p className="truncate text-xs text-[var(--run-muted)]">
                      {row.droppedBy}
                    </p>
                  )}
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}
                >
                  <Icon aria-hidden="true" className="h-3 w-3" />
                  {row.statusText}
                </span>
              </div>
              {row.secondTry && (
                <p className="mt-1 flex items-center gap-1.5 pl-8 text-xs text-[var(--run-wait)]">
                  <RotateCcw aria-hidden="true" className="h-3 w-3" />
                  Second try later
                </p>
              )}
              {row.release && (
                <p className="mt-2 rounded-md bg-[var(--run-wait-bg)] px-2 py-1.5 text-xs font-semibold text-[var(--run-wait)]">
                  Release this waitlist on the school’s site
                </p>
              )}
              <span className="sr-only">{`CRN ${row.crn}`}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

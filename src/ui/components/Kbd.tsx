import type { ReactNode } from 'react';

const TONE = {
  /** On a card: the options page. */
  card: 'bg-[var(--run-card)]',
  /** On the side panel, where the key sits a shade darker. */
  panel: 'bg-[var(--run-card-2)] text-[var(--run-text)]',
} as const;

export function Kbd({
  children,
  tone = 'card',
}: {
  children: ReactNode;
  tone?: keyof typeof TONE;
}) {
  return (
    <kbd
      className={`rounded border border-[var(--run-line)] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-xs ${TONE[tone]}`}
    >
      {children}
    </kbd>
  );
}

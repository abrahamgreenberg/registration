import type { ReactNode } from 'react';

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-[var(--run-line)] bg-[var(--run-card)] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-xs">
      {children}
    </kbd>
  );
}

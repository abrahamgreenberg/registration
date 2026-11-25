import type { ReactNode } from 'react';

export function PanelKbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-[var(--run-line)] bg-[var(--run-card-2)] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-xs text-[var(--run-text)]">
      {children}
    </kbd>
  );
}

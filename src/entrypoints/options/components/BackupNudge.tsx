import { BTN, BTN_SMALL } from './styles';

/** One quiet line above the list. Never a modal. */
export function BackupNudge({ onGo }: { onGo: () => void }) {
  return (
    <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] px-4 py-2 text-sm text-[var(--run-muted)]">
      Your plans have changed since your last backup.
      <button type="button" onClick={onGo} className={`${BTN} ${BTN_SMALL}`}>
        Back up now
      </button>
    </p>
  );
}

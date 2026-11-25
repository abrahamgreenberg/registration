type Props = {
  title: string;
  /** e.g. "3 of 9 left"; omitted when there is no run. */
  remaining?: string;
  /** e.g. "Plan frozen at 6:58 AM". */
  frozen?: string;
  autoCopy?: boolean;
  onAutoCopy?: (value: boolean) => void;
};

export function PanelHeader({
  title,
  remaining,
  frozen,
  autoCopy,
  onAutoCopy,
}: Props) {
  return (
    <header className="flex flex-col gap-2 border-b border-[var(--run-line)] pb-3">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="truncate font-[family-name:var(--font-heading)] text-base font-semibold">
          {title}
        </h1>
        {remaining && (
          <span className="shrink-0 text-sm text-[var(--run-muted)]">
            {remaining}
          </span>
        )}
      </div>
      {frozen && <p className="text-xs text-[var(--run-muted)]">{frozen}</p>}
      {autoCopy !== undefined && onAutoCopy && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-[var(--run-muted)]">
          <input
            type="checkbox"
            role="switch"
            aria-checked={autoCopy}
            checked={autoCopy}
            onChange={(e) => onAutoCopy(e.target.checked)}
            className="h-4 w-4 accent-[var(--run-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]"
          />
          Auto-copy next
          <span className="text-[var(--run-text)]">
            {autoCopy ? 'on' : 'off'}
          </span>
        </label>
      )}
    </header>
  );
}

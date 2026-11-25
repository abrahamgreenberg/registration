import { Keyboard } from 'lucide-react';
import { useState } from 'react';
import { browser } from 'wxt/browser';
import { useShortcuts } from '../hooks/useShortcuts';

export const SHORTCUTS_URL = 'chrome://extensions/shortcuts';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

/**
 * The global shortcuts with the keys Chrome has for them now, and a button to
 * change them. Uses the shared --run-* colors, so it works in both the light
 * main view and the dark panel.
 */
/**
 * Opens Chrome's shortcut settings. If Chrome refuses, copies the address so
 * it can be pasted. `compact` makes it a small button for tight places.
 */
export function ChangeShortcutsButton({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [note, setNote] = useState('');

  const change = async () => {
    setNote('');
    try {
      await browser.tabs.create({ url: SHORTCUTS_URL });
    } catch {
      try {
        await navigator.clipboard.writeText(SHORTCUTS_URL);
        setNote(`Paste this into the address bar: ${SHORTCUTS_URL}`);
      } catch {
        setNote(`Open this address in a new tab: ${SHORTCUTS_URL}`);
      }
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={change}
        title="Change the global shortcuts in Chrome"
        className={`inline-flex min-h-9 items-center gap-2 rounded-lg border border-[var(--run-line-strong,var(--run-line))] bg-[var(--run-card)] px-3 text-sm font-medium ${RING} ${
          compact ? 'text-[var(--run-muted)]' : ''
        }`}
      >
        <Keyboard aria-hidden="true" className="h-4 w-4" />
        {compact ? 'Shortcuts' : 'Change shortcuts'}
      </button>
      <p
        role="status"
        aria-live="polite"
        className={`text-xs ${note ? 'basis-full' : 'hidden'}`}
      >
        {note}
      </p>
    </>
  );
}

export function ShortcutsList() {
  const rows = useShortcuts();

  return (
    <div>
      <dl className="m-0 grid grid-cols-[max-content_1fr] items-center gap-x-3 gap-y-1.5 text-sm">
        {(rows ?? []).map((row) => (
          <div key={row.name} className="contents">
            <dt>
              {row.keys ? (
                <kbd className="rounded border border-[var(--run-line)] bg-[var(--run-card-2)] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-xs">
                  {row.keys}
                </kbd>
              ) : (
                <span className="text-xs text-[var(--run-muted)]">Not set</span>
              )}
            </dt>
            <dd className="m-0">{row.label}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ChangeShortcutsButton />
      </div>
    </div>
  );
}

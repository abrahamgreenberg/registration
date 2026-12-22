import { ArrowLeft, Compass, Keyboard, Upload } from 'lucide-react';
import { useState } from 'react';
import {
  MAX_BACKUP_BYTES,
  type ParseResult,
  parseBackup,
} from '../../../core/backup';
import { startOnboarding } from '../../../data/onboardingRepo';
import { ShortcutsList } from '../../../ui/components/ShortcutsList';
import { navigate } from '../../../ui/hooks/useHashRoute';
import { BackupPanel } from '../components/BackupPanel';
import { ImportPreview } from '../components/ImportPreview';
import { BTN } from '../components/styles';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

function Shortcuts() {
  return (
    <section
      aria-labelledby="shortcuts-heading"
      className="rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4"
    >
      <h2
        id="shortcuts-heading"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <Keyboard
          aria-hidden="true"
          className="h-5 w-5 text-[var(--run-accent)]"
        />
        Shortcuts
      </h2>
      <p className="mb-3 mt-1 text-sm text-[var(--run-muted)]">
        These work from any tab on registration day. On a Mac, Alt is Option.
      </p>
      <ShortcutsList />
    </section>
  );
}

function Tour() {
  const [error, setError] = useState<string | null>(null);
  return (
    <section
      aria-labelledby="tour-heading"
      className="rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4"
    >
      <h2
        id="tour-heading"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <Compass
          aria-hidden="true"
          className="h-5 w-5 text-[var(--run-accent)]"
        />
        Tour
      </h2>
      <p className="mb-3 mt-1 text-sm text-[var(--run-muted)]">
        The walkthrough from your first install, and the tips the side panel
        shows on your next run.
      </p>
      <button
        type="button"
        className={BTN}
        onClick={() => {
          setError(null);
          startOnboarding().then(
            () => navigate('/'),
            (e: unknown) =>
              setError(
                `Couldn't start the tour: ${e instanceof Error ? e.message : String(e)}`,
              ),
          );
        }}
      >
        Replay the tour
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--run-alert)]">
          {error}
        </p>
      )}
    </section>
  );
}

export function SettingsScreen() {
  const [result, setResult] = useState<ParseResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [reading, setReading] = useState(false);

  const onFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ''; // so the same file can be chosen again
    if (!file) return;
    setFileName(file.name);
    if (file.size > MAX_BACKUP_BYTES) {
      setResult({
        ok: false,
        errors: ['This file is too large to be a backup (over 5 MB)'],
      });
      return;
    }
    setReading(true);
    try {
      setResult(parseBackup(await file.text()));
    } catch {
      setResult({ ok: false, errors: ["That file couldn't be read"] });
    } finally {
      setReading(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <div className="mb-4">
        <a
          href="#/"
          className={`inline-flex items-center gap-1.5 text-sm font-medium text-[var(--run-accent)] hover:underline ${RING}`}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          All cycles
        </a>
      </div>
      <h1 className="mb-6 text-2xl font-bold">Backup &amp; settings</h1>

      <div className="flex flex-col gap-6">
        <BackupPanel />

        <section
          aria-labelledby="restore-heading"
          className="rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4"
        >
          <h2
            id="restore-heading"
            className="m-0 flex items-center gap-2 text-lg font-semibold"
          >
            <Upload
              aria-hidden="true"
              className="h-5 w-5 text-[var(--run-accent)]"
            />
            Restore from a backup
          </h2>
          <div className="mt-3">
            <label
              htmlFor="backup-file"
              className="mb-1 block text-sm font-medium"
            >
              Choose a backup file (.json)
            </label>
            <input
              id="backup-file"
              type="file"
              accept=".json,application/json"
              onChange={(e) => onFile(e.currentTarget)}
              className={`block text-sm ${RING}`}
            />
          </div>
          <p
            role="status"
            aria-live="polite"
            className="mt-2 min-h-5 text-sm text-[var(--run-muted)]"
          >
            {reading
              ? 'Reading the file…'
              : fileName && result
                ? `File: ${fileName}`
                : ''}
          </p>
          {result && (
            <ImportPreview key={fileName + String(result.ok)} result={result} />
          )}
        </section>

        <Shortcuts />
        <Tour />
      </div>
    </main>
  );
}

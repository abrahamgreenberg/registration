import { Download } from 'lucide-react';
import { useState } from 'react';
import {
  buildBackup,
  serializeBackup,
  summarizeBackup,
} from '../../../core/backup';
import {
  backupFileName,
  exportSummaryText,
  relativeTime,
  unreadableText,
} from '../../../core/format';
import { readAllForBackup, setLastExport } from '../../../data/repo';
import { useBackupMeta } from '../../../ui/hooks/useBackupMeta';
import { useCycles } from '../../../ui/hooks/useCycles';
import { BTN_PRIMARY } from './styles';

/** Saves text as a file with a temporary link. No permission is needed. */
function saveTextFile(text: string, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Let the download start before the address goes away.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Saves every readable cycle to a file and remembers when. */
export async function exportBackup(): Promise<string> {
  const { entries, unreadable } = await readAllForBackup();
  const left = new Set(
    unreadable.map((key) => key.replace(/^(cycle|plan):/, '')),
  );
  if (entries.length === 0) {
    return left.size > 0
      ? `Nothing was saved. ${unreadableText(left.size)}`
      : 'There is nothing to save yet.';
  }
  const now = new Date();
  const file = buildBackup(entries, now);
  saveTextFile(serializeBackup(file), backupFileName(now));
  await setLastExport(now.getTime());
  const saved = exportSummaryText(summarizeBackup(file));
  return left.size > 0 ? `${saved} ${unreadableText(left.size)}` : saved;
}

export function BackupPanel() {
  const { data: cycles, loading } = useCycles();
  const { meta } = useBackupMeta();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const empty = !loading && cycles.length === 0;

  const onExport = async () => {
    setBusy(true);
    setStatus('');
    try {
      setStatus(await exportBackup());
    } catch {
      setStatus("Couldn't save the backup. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="backup-heading"
      className="rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4"
    >
      <h2
        id="backup-heading"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <Download
          aria-hidden="true"
          className="h-5 w-5 text-[var(--run-accent)]"
        />
        Back up your plans
      </h2>
      <p className="mt-2 text-sm">
        Last backup:{' '}
        <strong>{relativeTime(meta.lastExportAt, Date.now())}</strong>
      </p>
      <p className="mt-1 text-sm text-[var(--run-muted)]">
        Your plans are stored only in this Chrome profile. A backup file lets
        you restore them or move them to another computer.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onExport}
          disabled={busy || empty || loading}
          aria-describedby={empty ? 'export-reason' : undefined}
          title={
            empty ? 'Create a cycle first' : 'Save all your cycles to a file'
          }
          className={BTN_PRIMARY}
        >
          Export backup
        </button>
        {empty && (
          <span id="export-reason" className="text-sm text-[var(--run-muted)]">
            There are no cycles to back up yet.
          </span>
        )}
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm">
        {status}
      </p>
    </section>
  );
}

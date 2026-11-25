import { useId, useState } from 'react';
import {
  type ImportMode,
  type ParseResult,
  summarizeBackup,
} from '../../../core/backup';
import { importPreviewText, plural } from '../../../core/format';
import { newId } from '../../../core/ids';
import { listCycles, writeImport } from '../../../data/repo';
import { useCycles } from '../../../ui/hooks/useCycles';
import { loadRuns, useRuns } from '../../../ui/hooks/useRuns';
import { RUN_IN_PROGRESS_TEXT, runImport } from '../../../ui/importFlow';
import { exportBackup } from './BackupPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { InfoTip } from './InfoTip';
import { discardRunFor } from './RunButton';
import { BTN_PRIMARY } from './styles';

export function ImportPreview({ result }: { result: ParseResult }) {
  const { data: cycles } = useCycles();
  const { runs } = useRuns();
  const groupName = useId();
  const [mode, setMode] = useState<ImportMode>('copies');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  if (!result.ok) {
    return (
      <div className="mt-3">
        <p className="text-sm font-medium text-[var(--run-alert)]">
          This file can't be imported:
        </p>
        <ul className="mt-1 list-disc pl-5 text-sm text-[var(--run-alert)]">
          {result.errors.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    );
  }

  const summary = summarizeBackup(result.file);
  const running = Object.values(runs).some((r) => r.status === 'running');
  const replacing = mode === 'replace';
  const blocked = replacing && running;

  const doImport = async () => {
    setBusy(true);
    setConfirming(false);
    setStatus(null);
    const outcome = await runImport(result.file, mode, {
      listCycles: async () => (await listCycles()).cycles,
      loadRuns,
      discardRun: discardRunFor,
      writeImport,
      now: () => Date.now(),
      newId,
    });
    setStatus({ ok: outcome.ok, text: outcome.message });
    setBusy(false);
  };

  const backUpFirst = async () => {
    setStatus(null);
    try {
      setStatus({ ok: true, text: await exportBackup() });
    } catch {
      setStatus({ ok: false, text: "Couldn't save the backup. Try again." });
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <p className="text-sm">{importPreviewText(summary)}</p>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 flex items-center gap-1.5 text-sm font-medium">
          How should it be imported?
          <InfoTip term="the import choices">
            <strong>Add as copies</strong> keeps everything you have and adds
            the file’s cycles next to it, renaming any with the same name.{' '}
            <strong>Replace everything</strong> removes your current cycles and
            plans first, so back up before you use it.
          </InfoTip>
        </legend>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name={groupName}
            checked={mode === 'copies'}
            onChange={() => {
              setMode('copies');
              setConfirming(false);
            }}
            className="mt-0.5"
          />
          Add as copies (your current plans stay as they are)
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name={groupName}
            checked={mode === 'replace'}
            onChange={() => {
              setMode('replace');
              setConfirming(false);
            }}
            className="mt-0.5"
          />
          Replace everything
        </label>
      </fieldset>

      {replacing && (
        <div className="rounded-md border-2 border-[var(--chip-draft-fg)] bg-[var(--chip-draft-bg)] p-3 text-sm text-[var(--chip-draft-fg)]">
          <p className="font-semibold">
            ⚠ This removes your current {plural(cycles.length, 'cycle')} and
            plans and replaces them with the {summary.cycles} in this file.
          </p>
          <button
            type="button"
            onClick={backUpFirst}
            className="mt-1 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]"
          >
            Back up current plans first
          </button>
        </div>
      )}

      {blocked && (
        <p role="alert" className="text-sm text-[var(--run-alert)]">
          {RUN_IN_PROGRESS_TEXT}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || blocked || summary.cycles === 0}
          onClick={replacing ? () => setConfirming(true) : doImport}
          className={BTN_PRIMARY}
        >
          {replacing ? 'Replace everything…' : 'Import'}
        </button>
      </div>

      {replacing && confirming && (
        <ConfirmDialog
          title="Replace everything?"
          confirmLabel="Replace"
          busy={busy}
          onConfirm={doImport}
          onCancel={() => setConfirming(false)}
        >
          Your current {plural(cycles.length, 'cycle')} and plans are removed
          and replaced with the {summary.cycles} in this file. This cannot be
          undone.
        </ConfirmDialog>
      )}

      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 text-sm ${status && !status.ok ? 'text-[var(--run-alert)]' : ''}`}
      >
        {status?.text}
        {status?.ok && (
          <>
            {' '}
            <a
              href="#/"
              className="text-[var(--run-accent)] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]"
            >
              Go to your cycles
            </a>
          </>
        )}
      </p>
    </div>
  );
}

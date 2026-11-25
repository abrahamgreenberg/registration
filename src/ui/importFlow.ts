import {
  type BackupFile,
  type ImportMode,
  type ImportPlan,
  planImport,
  summarizeBackup,
} from '../core/backup';
import { plural } from '../core/format';
import type { Cycle } from '../core/schema';
import type { RunsSnapshot } from './hooks/useRuns';

export type ImportDeps = {
  listCycles(): Promise<Cycle[]>;
  loadRuns(): Promise<RunsSnapshot>;
  /** Removes one cycle's run through the service worker; rejects with a message. */
  discardRun(cycleId: string): Promise<void>;
  writeImport(plan: ImportPlan): Promise<void>;
  now(): number;
  newId(): string;
};

export const RUN_IN_PROGRESS_TEXT =
  'A run is in progress. End or remove it first.';

export type ImportOutcome = { ok: boolean; message: string };

/**
 * Runs an import in a safe order. Replace first removes every ended run, then
 * works out the import, then writes it. If anything fails before the write,
 * no cycle or plan has been touched.
 */
export async function runImport(
  file: BackupFile,
  mode: ImportMode,
  deps: ImportDeps,
): Promise<ImportOutcome> {
  try {
    const cycles = await deps.listCycles();
    const runs = await deps.loadRuns();
    const entries = Object.entries(runs.runs);
    const running = entries.some(([, info]) => info.status === 'running');

    if (mode === 'replace') {
      if (running) return { ok: false, message: RUN_IN_PROGRESS_TEXT };
      for (const [cycleId] of entries) await deps.discardRun(cycleId);
    }

    const plan = planImport(
      file,
      { cycles, hasRunInProgress: mode === 'replace' && running },
      mode,
      deps.now(),
      deps.newId,
    );
    if (!plan.ok) return { ok: false, message: RUN_IN_PROGRESS_TEXT };

    await deps.writeImport(plan);

    const count = summarizeBackup(file).cycles;
    if (mode === 'replace') {
      return {
        ok: true,
        message: `Replaced your plans with ${plural(count, 'cycle')}.`,
      };
    }
    const renamed = plan.renamed > 0 ? ` (${plan.renamed} renamed)` : '';
    return { ok: true, message: `Added ${plural(count, 'cycle')}${renamed}.` };
  } catch (e) {
    return {
      ok: false,
      message:
        e instanceof Error ? e.message : 'The import could not be finished.',
    };
  }
}

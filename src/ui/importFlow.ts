import {
  type BackupFile,
  type ImportMode,
  type ImportPlan,
  planImport,
  summarizeBackup,
} from '../core/backup';
import { plural } from '../core/format';
import type { RunStatus } from '../core/runView';
import type { Cycle } from '../core/schema';

export type ImportDeps = {
  listCycles(): Promise<Cycle[]>;
  loadRunStatus(): Promise<RunStatus>;
  writeImport(plan: ImportPlan): Promise<void>;
  now(): number;
  newId(): string;
};

export const RUN_IN_PROGRESS_TEXT =
  'A run is in progress. Finish or end it first.';

export type ImportOutcome = { ok: boolean; message: string };

/**
 * Runs an import in a safe order: works out the import, then writes it. A
 * replace is refused while a run is in progress. If anything fails before the
 * write, no cycle or plan has been touched.
 */
export async function runImport(
  file: BackupFile,
  mode: ImportMode,
  deps: ImportDeps,
): Promise<ImportOutcome> {
  try {
    const cycles = await deps.listCycles();
    const status = await deps.loadRunStatus();
    const running = status.run?.status === 'running';

    if (mode === 'replace' && running) {
      return { ok: false, message: RUN_IN_PROGRESS_TEXT };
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

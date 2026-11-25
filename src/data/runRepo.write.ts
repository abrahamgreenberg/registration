import { browser } from 'wxt/browser';
import { LastRan, Run } from '../core/runSchema';
import { currentRunKey, dryRunKey, lastRanKey } from './keys';
import { ensureSchema } from './migrations';
import { getLastRan } from './runRepo.read';

// Writes only, and only the service worker (src/background/**) may import
// this file. A test enforces that. Each function is one storage call, except
// `startRun`, which reads the last-ran record first.

const area = () => browser.storage.local;

/** Stores the run's progress. */
export async function saveRun(run: Run): Promise<void> {
  await ensureSchema(area());
  await area().set({ [currentRunKey()]: Run.parse(run) });
}

/**
 * Makes `run` the one run (replacing any other) and stamps its cycle as last
 * run at `run.startedAt`, in the same call.
 */
export async function startRun(run: Run): Promise<void> {
  await ensureSchema(area());
  const lastRan = await getLastRan();
  await area().set({
    [currentRunKey()]: Run.parse(run),
    [lastRanKey()]: LastRan.parse({
      ...lastRan,
      [run.cycleId]: run.startedAt,
    }),
  });
}

/** Clears the one run. The last-ran stamps stay. */
export async function deleteRun(): Promise<void> {
  await ensureSchema(area());
  await area().remove(currentRunKey());
}

/**
 * Stores the dry run in session storage: memory only, never written to disk,
 * and never touching the real run or the last-ran stamps.
 */
export async function saveDryRun(run: Run): Promise<void> {
  await browser.storage.session.set({ [dryRunKey()]: Run.parse(run) });
}

export async function deleteDryRun(): Promise<void> {
  await browser.storage.session.remove(dryRunKey());
}

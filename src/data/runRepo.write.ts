import { browser } from 'wxt/browser';
import { ActiveRun, Run } from '../core/runSchema';
import { activeRunKey, dryRunKey, runKey } from './keys';
import { ensureSchema } from './migrations';

// Writes only, and only the service worker (src/background/**) may import
// this file. A test enforces that. Each function is one storage call.

const area = () => browser.storage.local;

/**
 * Stores the run. Pass `active` to change the active run in the same call:
 * a cycle id to make it active, or null to clear it.
 */
export async function saveRun(
  run: Run,
  options: { active?: string | null } = {},
): Promise<void> {
  await ensureSchema(area());
  const items: Record<string, unknown> = {
    [runKey(run.cycleId)]: Run.parse(run),
  };
  if (options.active !== undefined) {
    items[activeRunKey()] = ActiveRun.parse({ cycleId: options.active });
  }
  await area().set(items);
}

export async function setActiveRun(cycleId: string | null): Promise<void> {
  await ensureSchema(area());
  await area().set({
    [activeRunKey()]: ActiveRun.parse({ cycleId }),
  });
}

/**
 * Stores the dry run in session storage: memory only, never written to disk,
 * and never touching a real run or the active-run record.
 */
export async function saveDryRun(run: Run): Promise<void> {
  await browser.storage.session.set({ [dryRunKey()]: Run.parse(run) });
}

export async function deleteDryRun(): Promise<void> {
  await browser.storage.session.remove(dryRunKey());
}

/**
 * Deletes the run record. With `clearActive`, the active-run record goes in
 * the same call (no active record means no active run).
 */
export async function deleteRun(
  cycleId: string,
  options: { clearActive?: boolean } = {},
): Promise<void> {
  await ensureSchema(area());
  await area().remove(
    options.clearActive ? [runKey(cycleId), activeRunKey()] : [runKey(cycleId)],
  );
}

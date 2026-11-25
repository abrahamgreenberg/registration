import { browser } from 'wxt/browser';
import { ActiveRun, Run } from '../core/runSchema';
import { activeRunKey, dryRunKey, isRunKey, runKey } from './keys';

// Reads only. The UI may import this file; writes live in runRepo.write.ts,
// which only the service worker may import.

const area = () => browser.storage.local;

export type RunRead =
  | { kind: 'none' }
  | { kind: 'ok'; run: Run }
  | { kind: 'unreadable'; message: string };

const describe = (key: string, error: { message: string }) =>
  `The stored record "${key}" is unreadable (${error.message}). It was not changed.`;

/** An unreadable record is reported, never deleted. */
export async function getRun(cycleId: string): Promise<RunRead> {
  const key = runKey(cycleId);
  const raw = (await area().get(key))[key];
  if (raw === undefined) return { kind: 'none' };
  const parsed = Run.safeParse(raw);
  if (!parsed.success) {
    console.warn(`Skipping unreadable record "${key}"`, parsed.error);
    return { kind: 'unreadable', message: describe(key, parsed.error) };
  }
  return { kind: 'ok', run: parsed.data };
}

export type ActiveRunRead = {
  /** The cycle whose run is active, or null if none. */
  cycleId: string | null;
  unreadable: boolean;
};

export async function getActiveRun(): Promise<ActiveRunRead> {
  const key = activeRunKey();
  const raw = (await area().get(key))[key];
  if (raw === undefined) return { cycleId: null, unreadable: false };
  const parsed = ActiveRun.safeParse(raw);
  if (!parsed.success) {
    console.warn(`Skipping unreadable record "${key}"`, parsed.error);
    return { cycleId: null, unreadable: true };
  }
  return { cycleId: parsed.data.cycleId, unreadable: false };
}

/**
 * The dry run, if there is one. It lives in session storage (memory only). A
 * record that cannot be read is treated as no dry run: it is disposable.
 */
export async function getDryRun(): Promise<Run | null> {
  const raw = (await browser.storage.session.get(dryRunKey()))[dryRunKey()];
  const parsed = Run.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function listRuns(): Promise<{
  runs: Run[];
  unreadable: string[];
}> {
  const all = await area().get(null);
  const runs: Run[] = [];
  const unreadable: string[] = [];
  for (const [key, raw] of Object.entries(all)) {
    if (!isRunKey(key)) continue;
    const parsed = Run.safeParse(raw);
    if (parsed.success) {
      runs.push(parsed.data);
    } else {
      console.warn(`Skipping unreadable record "${key}"`, parsed.error);
      unreadable.push(key);
    }
  }
  return { runs, unreadable };
}

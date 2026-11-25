import { browser } from 'wxt/browser';
import { LastRan, Run } from '../core/runSchema';
import { currentRunKey, dryRunKey, lastRanKey } from './keys';

// Reads only. The UI may import this file; writes live in runRepo.write.ts,
// which only the service worker may import.

const area = () => browser.storage.local;

export type RunRead =
  | { kind: 'none' }
  | { kind: 'ok'; run: Run }
  | { kind: 'unreadable'; message: string };

const describe = (key: string, error: { message: string }) =>
  `The stored record "${key}" is unreadable (${error.message}). It was not changed.`;

/** The one run. An unreadable record is reported, never deleted. */
export async function getCurrentRun(): Promise<RunRead> {
  const key = currentRunKey();
  const raw = (await area().get(key))[key];
  if (raw === undefined) return { kind: 'none' };
  const parsed = Run.safeParse(raw);
  if (!parsed.success) {
    console.warn(`Skipping unreadable record "${key}"`, parsed.error);
    return { kind: 'unreadable', message: describe(key, parsed.error) };
  }
  return { kind: 'ok', run: parsed.data };
}

/** When each cycle's run was last started. Unreadable means never. */
export async function getLastRan(): Promise<LastRan> {
  const key = lastRanKey();
  const raw = (await area().get(key))[key];
  if (raw === undefined) return {};
  const parsed = LastRan.safeParse(raw);
  if (!parsed.success) {
    console.warn(`Ignoring unreadable record "${key}"`, parsed.error);
    return {};
  }
  return parsed.data;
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

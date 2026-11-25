import { useMemo } from 'react';
import { type RunState, replay } from '../../core/engine';
import { DRY_RUN_TTL_MS, nextUpAttempt, summarizeRun } from '../../core/run';
import type { Run } from '../../core/runSchema';
import { currentRunKey, dryRunKey, lastRanKey } from '../../data/keys';
import { getCurrentRun, getDryRun } from '../../data/runRepo.read';
import { onStorageChange, useLiveQuery } from './useLiveQuery';

export type RunSnapshot =
  | { kind: 'none' }
  | { kind: 'unreadable'; message: string }
  | { kind: 'ok'; run: Run; dry: boolean };

/**
 * Reads the run the panel shows: the dry run if there is one, otherwise the
 * real run. Never changes anything.
 */
export async function loadRunSnapshot(): Promise<RunSnapshot> {
  const practice = await getDryRun();
  if (practice && Date.now() - practice.startedAt <= DRY_RUN_TTL_MS) {
    return { kind: 'ok', run: practice, dry: true };
  }
  const read = await getCurrentRun();
  if (read.kind === 'ok') return { kind: 'ok', run: read.run, dry: false };
  if (read.kind === 'unreadable') {
    return { kind: 'unreadable', message: read.message };
  }
  return { kind: 'none' };
}

/** Does this storage change touch the run or the last-ran stamps? */
export function touchesRun(changes: Record<string, unknown>): boolean {
  return currentRunKey() in changes || lastRanKey() in changes;
}

const subscribe = onStorageChange(
  (changes, area) =>
    (area === 'local' && touchesRun(changes)) ||
    (area === 'session' && dryRunKey() in changes),
);

/**
 * The run the panel shows, replayed from its frozen plan. It follows storage, so a
 * change made by a global shortcut shows up here too.
 */
export function useRun() {
  const { data: snapshot, error: failed } = useLiveQuery(
    loadRunSnapshot,
    subscribe,
  );

  const run = snapshot?.kind === 'ok' ? snapshot.run : null;
  const derived = useMemo(() => {
    if (!run) return { state: null, nextUp: null, summary: null };
    const state: RunState = replay(run.plan, run.events);
    return {
      state,
      nextUp: nextUpAttempt(run),
      summary: summarizeRun(run),
    };
  }, [run]);

  return {
    loading: snapshot === undefined && failed === null,
    run,
    /** True when the run shown is a dry run (practice, kept in memory). */
    dry: snapshot?.kind === 'ok' && snapshot.dry,
    ...derived,
    unreadable: snapshot?.kind === 'unreadable' ? snapshot.message : null,
    error: failed,
  };
}

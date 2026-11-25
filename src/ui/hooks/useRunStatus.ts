import { replay } from '../../core/engine';
import type { Run } from '../../core/runSchema';
import type { RunInfo, RunStatus } from '../../core/runView';
import { getCurrentRun, getLastRan } from '../../data/runRepo.read';
import { onStorageChange, useLiveQuery } from './useLiveQuery';
import { touchesRun } from './useRun';

export function runInfoFor(run: Run): RunInfo {
  const over = replay(run.plan, run.events).finished || run.endedAt !== null;
  return {
    cycleId: run.cycleId,
    status: over ? 'finished' : 'running',
    startedAt: run.startedAt,
  };
}

/** Reads the one run and the last-ran stamps. An unreadable run is reported, never touched. */
export async function loadRunStatus(): Promise<RunStatus> {
  const [read, lastRan] = await Promise.all([getCurrentRun(), getLastRan()]);
  return {
    run: read.kind === 'ok' ? runInfoFor(read.run) : null,
    unreadable: read.kind === 'unreadable',
    lastRan,
  };
}

const EMPTY: RunStatus = { run: null, unreadable: false, lastRan: {} };

const subscribe = onStorageChange(
  (changes, area) => area === 'local' && touchesRun(changes),
);

/** The one run and when each cycle last ran, kept current as storage changes. */
export function useRunStatus(): {
  loading: boolean;
  status: RunStatus;
  error: Error | null;
} {
  const { loading, data, error } = useLiveQuery(loadRunStatus, subscribe);
  return { loading, status: data ?? EMPTY, error };
}

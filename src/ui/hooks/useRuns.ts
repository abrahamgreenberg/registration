import { replay } from '../../core/engine';
import type { Run } from '../../core/runSchema';
import type { RunInfo } from '../../core/runView';
import { getActiveRun, listRuns } from '../../data/runRepo.read';
import { onStorageChange, useLiveQuery } from './useLiveQuery';
import { touchesRun } from './useRun';

export type RunsSnapshot = {
  /** Every run on record, by cycle id. */
  runs: Record<string, RunInfo>;
  /** The cycle whose run the panel shows, if any (running or not). */
  activeCycleId: string | null;
};

export function runInfoFor(run: Run): RunInfo {
  const finished = replay(run.plan, run.events).finished;
  return {
    status: finished ? 'finished' : run.endedAt !== null ? 'ended' : 'running',
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    unreadable: false,
  };
}

/** Reads every run record. Unreadable ones are listed, never touched. */
export async function loadRuns(): Promise<RunsSnapshot> {
  const [{ runs: found, unreadable }, active] = await Promise.all([
    listRuns(),
    getActiveRun(),
  ]);
  const runs: Record<string, RunInfo> = {};
  for (const run of found) runs[run.cycleId] = runInfoFor(run);
  for (const key of unreadable) {
    runs[key.replace(/^run:/, '')] = {
      status: 'ended',
      startedAt: 0,
      endedAt: null,
      unreadable: true,
    };
  }
  return { runs, activeCycleId: active.cycleId };
}

const EMPTY: RunsSnapshot = { runs: {}, activeCycleId: null };

const subscribe = onStorageChange(
  (changes, area) => area === 'local' && touchesRun(changes),
);

/** Which cycles have runs, kept current as storage changes. */
export function useRuns() {
  const { loading, data, error } = useLiveQuery(loadRuns, subscribe);
  const snapshot = data ?? EMPTY;
  return {
    loading,
    runs: snapshot.runs,
    activeCycleId: snapshot.activeCycleId,
    error,
  };
}

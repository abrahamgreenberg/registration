import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { replay } from '../../core/engine';
import type { Run } from '../../core/runSchema';
import type { RunInfo } from '../../core/runView';
import { getActiveRun, listRuns } from '../../data/runRepo.read';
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

/** Which cycles have runs, kept current as storage changes. */
export function useRuns() {
  const [state, setState] = useState<{
    loading: boolean;
    snapshot: RunsSnapshot;
    error: Error | null;
  }>({ loading: true, snapshot: EMPTY, error: null });

  useEffect(() => {
    let alive = true;
    let latest = 0;
    const load = () => {
      const mine = ++latest;
      loadRuns().then(
        (snapshot) => {
          if (alive && mine === latest) {
            setState({ loading: false, snapshot, error: null });
          }
        },
        (e) => {
          if (alive && mine === latest) {
            setState((s) => ({
              ...s,
              loading: false,
              error: e instanceof Error ? e : new Error(String(e)),
            }));
          }
        },
      );
    };
    load();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && touchesRun(changes)) load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  return {
    loading: state.loading,
    runs: state.snapshot.runs,
    activeCycleId: state.snapshot.activeCycleId,
    error: state.error,
  };
}

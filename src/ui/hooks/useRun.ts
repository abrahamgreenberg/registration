import { useEffect, useMemo, useState } from 'react';
import { browser } from 'wxt/browser';
import { type RunState, replay } from '../../core/engine';
import { DRY_RUN_TTL_MS, nextUpAttempt, summarizeRun } from '../../core/run';
import type { Run } from '../../core/runSchema';
import { activeRunKey, dryRunKey, isRunKey } from '../../data/keys';
import { getActiveRun, getDryRun, getRun } from '../../data/runRepo.read';

export type RunSnapshot =
  | { kind: 'none' }
  | { kind: 'unreadable'; message: string }
  | { kind: 'ok'; run: Run; dry: boolean };

/**
 * Reads the run the panel shows: the dry run if there is one, otherwise the
 * active run. Never changes anything.
 */
export async function loadRunSnapshot(): Promise<RunSnapshot> {
  const practice = await getDryRun();
  if (practice && Date.now() - practice.startedAt <= DRY_RUN_TTL_MS) {
    return { kind: 'ok', run: practice, dry: true };
  }
  const active = await getActiveRun();
  if (active.unreadable) {
    return {
      kind: 'unreadable',
      message: 'The active-run record could not be read.',
    };
  }
  if (active.cycleId === null) return { kind: 'none' };
  const read = await getRun(active.cycleId);
  if (read.kind === 'ok') return { kind: 'ok', run: read.run, dry: false };
  if (read.kind === 'unreadable') {
    return { kind: 'unreadable', message: read.message };
  }
  return { kind: 'none' };
}

/** Does this storage change touch a run? */
export function touchesRun(changes: Record<string, unknown>): boolean {
  return Object.keys(changes).some((k) => k === activeRunKey() || isRunKey(k));
}

/**
 * The active run, replayed from its frozen plan. It follows storage, so a
 * change made by a global shortcut shows up here too.
 */
export function useRun() {
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [failed, setFailed] = useState<Error | null>(null);

  useEffect(() => {
    let latest = 0;
    let alive = true;
    const load = () => {
      const mine = ++latest;
      loadRunSnapshot().then(
        (next) => {
          if (alive && mine === latest) {
            setSnapshot(next);
            setFailed(null);
          }
        },
        (e) => {
          if (alive && mine === latest) {
            setFailed(e instanceof Error ? e : new Error(String(e)));
          }
        },
      );
    };
    load();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && touchesRun(changes)) load();
      if (area === 'session' && dryRunKey() in changes) load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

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
    loading: snapshot === null && failed === null,
    run,
    /** True when the run shown is a dry run (practice, kept in memory). */
    dry: snapshot?.kind === 'ok' && snapshot.dry,
    ...derived,
    unreadable: snapshot?.kind === 'unreadable' ? snapshot.message : null,
    error: failed,
  };
}

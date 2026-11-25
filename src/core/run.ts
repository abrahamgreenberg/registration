import { type Outcome, type RunEvent, type RunState, replay } from './engine';
import type { Run } from './runSchema';
import type { Attempt, Plan } from './schema';

/** A dry run nobody finished or left is dropped after this long. */
export const DRY_RUN_TTL_MS = 3 * 60 * 60 * 1000;

/** A repeat of the same outcome inside this window is a doubled keypress. */
export const DUPLICATE_WINDOW_MS = 600;

export type ApplyResult =
  | {
      kind: 'applied';
      attemptId: string;
      outcome: Outcome;
      nextUp: string | null;
      finished: boolean;
    }
  | { kind: 'ignored_duplicate' }
  | { kind: 'stale'; nextUp: string | null }
  | { kind: 'finished' }
  | { kind: 'rejected'; reason: string };

/** Starts a run on a deep copy of the plan, so later edits cannot reach it. */
export function createRun(plan: Plan, cycleId: string, now: number): Run {
  return {
    cycleId,
    startedAt: now,
    endedAt: null,
    plan: JSON.parse(JSON.stringify(plan)) as Plan,
    events: [],
    autoCopy: true,
    lastAppliedAt: 0,
  };
}

/** The run's state, derived from its frozen plan and events. */
export const runState = (run: Run): RunState => replay(run.plan, run.events);

export function nextUpAttempt(run: Run): Attempt | null {
  const { nextUp } = runState(run);
  return run.plan.attempts.find((a) => a.id === nextUp) ?? null;
}

/**
 * Records an outcome for whichever attempt is next up. Checks run in this
 * order: finished, stale, duplicate press. The input run is never changed.
 */
export function applyOutcome(
  run: Run,
  input: { outcome: Outcome; expectedAttemptId?: string },
  now: number,
): { run: Run; result: ApplyResult } {
  const before = runState(run);
  const nextUp = before.nextUp;
  if (nextUp === null) return { run, result: { kind: 'finished' } };

  if (
    input.expectedAttemptId !== undefined &&
    input.expectedAttemptId !== nextUp
  ) {
    return { run, result: { kind: 'stale', nextUp } };
  }

  const last = run.events[run.events.length - 1];
  if (
    last !== undefined &&
    last.outcome === input.outcome &&
    now - run.lastAppliedAt < DUPLICATE_WINDOW_MS
  ) {
    return { run, result: { kind: 'ignored_duplicate' } };
  }

  const event: RunEvent = { attemptId: nextUp, outcome: input.outcome };
  const events = [...run.events, event];
  const after = replay(run.plan, events);
  if (after.rejected.length > 0) {
    return {
      run,
      result: {
        kind: 'rejected',
        reason: `The engine rejected the event (${after.rejected[0]?.reason}).`,
      },
    };
  }

  const next: Run = {
    ...run,
    events,
    lastAppliedAt: now,
    endedAt: after.finished ? now : run.endedAt,
  };
  return {
    run: next,
    result: {
      kind: 'applied',
      attemptId: nextUp,
      outcome: input.outcome,
      nextUp: after.nextUp,
      finished: after.finished,
    },
  };
}

/**
 * Removes the last event. A run that is no longer finished is open again, and
 * an immediate redo is allowed.
 */
export function undoRun(run: Run): { run: Run; undone: RunEvent | null } {
  const undone = run.events[run.events.length - 1];
  if (undone === undefined) return { run, undone: null };
  const events = run.events.slice(0, -1);
  const finished = replay(run.plan, events).finished;
  return {
    run: {
      ...run,
      events,
      lastAppliedAt: 0,
      endedAt: finished ? run.endedAt : null,
    },
    undone,
  };
}

export type RunSummary = {
  registered: Attempt[];
  waitlisted: Attempt[];
  /** Dropped while waitlisted: drop these on the school's site. */
  dropWaitlists: Attempt[];
  full: Attempt[];
  skipped: Attempt[];
  /** Everything dropped by a rule, with the attempt that dropped it. */
  retired: Array<{ attempt: Attempt; by: Attempt | null }>;
  /** Still open when the run stopped. */
  untried: Attempt[];
  finished: boolean;
};

/** Lists by outcome, each in rank order. */
export function summarizeRun(run: Run): RunSummary {
  const state = runState(run);
  const byId = new Map(run.plan.attempts.map((a) => [a.id, a]));
  const of = (status: string) =>
    run.plan.attempts.filter((a) => state.byId[a.id]?.status === status);
  const retired = of('retired').map((attempt) => {
    const by = state.byId[attempt.id]?.retiredBy;
    return { attempt, by: by ? (byId.get(by) ?? null) : null };
  });
  return {
    registered: of('registered'),
    waitlisted: of('waitlisted'),
    dropWaitlists: retired
      .filter(({ attempt }) => state.byId[attempt.id]?.dropWaitlist === true)
      .map(({ attempt }) => attempt),
    full: of('full'),
    skipped: of('skipped'),
    retired,
    untried: of('open'),
    finished: state.finished,
  };
}

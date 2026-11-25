import type { Attempt, Plan } from './schema';

export type Outcome = 'R' | 'W' | 'F' | 'X';
export type Status =
  | 'open'
  | 'registered'
  | 'waitlisted'
  | 'full'
  | 'skipped'
  | 'retired';
export type RunEvent = { attemptId: string; outcome: Outcome };

export type AttemptState = {
  status: Status;
  /** F happened once on a retryOnce attempt; it waits for its second offer. */
  retryPending: boolean;
  /** Retired while it was waitlisted. */
  dropWaitlist: boolean;
  /** Id of the attempt whose outcome retired it. */
  retiredBy: string | null;
};

type Rejected = {
  index: number;
  event: RunEvent;
  reason: 'unknown_attempt' | 'not_actionable';
};

export type RunState = {
  byId: Record<string, AttemptState>;
  /** Group id (or `solo:<attemptId>`) to held count. */
  held: Record<string, number>;
  nextUp: string | null;
  finished: boolean;
  rejected: Rejected[];
};

export function groupKey(attempt: Attempt): string {
  return attempt.groupId ?? `solo:${attempt.id}`;
}

/** The group's need, or 1 for a solo attempt or an unknown group. */
export function groupNeed(plan: Plan, key: string): number {
  return plan.groups.find((g) => g.id === key)?.need ?? 1;
}

/** Registered attempts plus waitlisted attempts that secure their seat. */
function isHeld(attempt: Attempt, state: AttemptState | undefined): boolean {
  if (!state) return false;
  return (
    state.status === 'registered' ||
    (state.status === 'waitlisted' && attempt.onWaitlisted === 'secure')
  );
}

function computeHeld(
  plan: Plan,
  byId: Record<string, AttemptState>,
): Record<string, number> {
  const held: Record<string, number> = {};
  for (const g of plan.groups) held[g.id] = 0;
  for (const a of plan.attempts) {
    const key = groupKey(a);
    held[key] = (held[key] ?? 0) + (isHeld(a, byId[a.id]) ? 1 : 0);
  }
  return held;
}

/** First open attempt that is not waiting for a retry, else first retry. */
export function computeNextUp(
  plan: Plan,
  byId: Record<string, AttemptState>,
): string | null {
  const open = plan.attempts.filter((a) => byId[a.id]?.status === 'open');
  const fresh = open.find((a) => !byId[a.id]?.retryPending);
  return (fresh ?? open[0])?.id ?? null;
}

function build(
  plan: Plan,
  byId: Record<string, AttemptState>,
  rejected: Rejected[],
): RunState {
  const nextUp = computeNextUp(plan, byId);
  return {
    byId,
    held: computeHeld(plan, byId),
    nextUp,
    finished: nextUp === null,
    rejected,
  };
}

export function initialState(plan: Plan): RunState {
  const byId: Record<string, AttemptState> = {};
  for (const a of plan.attempts) {
    byId[a.id] = {
      status: 'open',
      retryPending: false,
      dropWaitlist: false,
      retiredBy: null,
    };
  }
  return build(plan, byId, []);
}

/** Retires `target` if it is still open or waitlisted. */
function retire(
  byId: Record<string, AttemptState>,
  target: string,
  by: string,
): void {
  const current = byId[target];
  if (!current) return;
  if (current.status !== 'open' && current.status !== 'waitlisted') return;
  byId[target] = {
    status: 'retired',
    retryPending: false,
    dropWaitlist: current.status === 'waitlisted',
    retiredBy: by,
  };
}

/**
 * Applies one outcome. Pure: the given state is never changed.
 *
 * Rules (see the Phase 2 addendum):
 * - R registers; W-secure waitlists and counts as held; W-keep only waitlists.
 * - Once a group's held count reaches its need, its other open or waitlisted
 *   attempts are retired. Attempts that are themselves held (registered, or
 *   waitlisted with 'secure') are never retired.
 * - alsoRetire applies on R only.
 * - F on a retryOnce attempt that has not been retried parks it for a retry;
 *   any other F makes it 'full' for good.
 * - X skips. Events on attempts that are not 'open' are rejected.
 */
export function applyEvent(
  plan: Plan,
  state: RunState,
  event: RunEvent,
  index = 0,
): RunState {
  const reject = (reason: Rejected['reason']): RunState => ({
    ...state,
    rejected: [...state.rejected, { index, event, reason }],
  });

  const attempt = plan.attempts.find((a) => a.id === event.attemptId);
  if (!attempt) return reject('unknown_attempt');
  const current = state.byId[attempt.id];
  if (!current) return reject('not_actionable');
  if (current.status !== 'open') return reject('not_actionable');

  const byId: Record<string, AttemptState> = { ...state.byId };
  const set = (status: Status, retryPending = false) => {
    byId[attempt.id] = { ...current, status, retryPending };
  };

  const retireGroupMates = () => {
    const key = groupKey(attempt);
    const held = plan.attempts.filter(
      (a) => groupKey(a) === key && isHeld(a, byId[a.id]),
    ).length;
    if (held < groupNeed(plan, key)) return;
    for (const mate of plan.attempts) {
      if (mate.id === attempt.id || groupKey(mate) !== key) continue;
      if (isHeld(mate, byId[mate.id])) continue;
      retire(byId, mate.id, attempt.id);
    }
  };

  switch (event.outcome) {
    case 'R': {
      set('registered');
      retireGroupMates();
      for (const id of attempt.onRegistered.alsoRetire) {
        if (id !== attempt.id) retire(byId, id, attempt.id);
      }
      break;
    }
    case 'W': {
      set('waitlisted');
      if (attempt.onWaitlisted === 'secure') retireGroupMates();
      break;
    }
    case 'F': {
      if (attempt.onFull === 'retryOnce' && !current.retryPending) {
        set('open', true);
      } else {
        set('full');
      }
      break;
    }
    case 'X':
      set('skipped');
      break;
  }

  return build(plan, byId, state.rejected);
}

export function replay(plan: Plan, events: RunEvent[]): RunState {
  return events.reduce(
    (state, event, i) => applyEvent(plan, state, event, i),
    initialState(plan),
  );
}

export type Preview = {
  becomes: Status;
  /** Attempts this outcome would retire. */
  retires: string[];
  /** True if the attempt would count toward its group's need. */
  countsTowardNeed: boolean;
  rejected: boolean;
};

export function previewOutcome(
  plan: Plan,
  state: RunState,
  attemptId: string,
  outcome: Outcome,
): Preview {
  const next = applyEvent(plan, state, { attemptId, outcome });
  const attempt = plan.attempts.find((a) => a.id === attemptId);
  const before = state.byId[attemptId];
  const after = next.byId[attemptId];
  const rejected = next.rejected.length > state.rejected.length;
  if (rejected || !attempt || !before || !after) {
    return {
      becomes: before?.status ?? 'open',
      retires: [],
      countsTowardNeed: false,
      rejected: true,
    };
  }
  return {
    becomes: after.status,
    retires: plan.attempts
      .filter(
        (a) =>
          state.byId[a.id]?.status !== 'retired' &&
          next.byId[a.id]?.status === 'retired',
      )
      .map((a) => a.id),
    countsTowardNeed: isHeld(attempt, after),
    rejected: false,
  };
}

// Pure: what the run chip and the run button say for a cycle.

/** The one stored run, as the cycle list needs to see it. */
export type RunInfo = {
  cycleId: string;
  /** Running until it finishes or ends. */
  status: 'running' | 'finished';
  startedAt: number;
};

/** Everything the cycle screens know about runs. */
export type RunStatus = {
  /** The one run, if there is one. */
  run: RunInfo | null;
  /** A run is stored but could not be read. */
  unreadable: boolean;
  /** When each cycle's run was last started. */
  lastRan: Record<string, number>;
};

export type RunChipInfo = { label: string; tone: 'blue' | 'grey' };

/** "Nov 24", plus the year when it is not this year. Browser time zone. */
function shortDate(at: number, now: number): string {
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(new Date(at));
}

/** "Run in progress" for the cycle that has the run, else "Ran Nov 24". */
export function runChipFor(
  status: RunStatus,
  cycleId: string,
  now: number,
): RunChipInfo | null {
  if (status.run?.cycleId === cycleId && status.run.status === 'running') {
    return { label: 'Run in progress', tone: 'blue' };
  }
  const at = status.lastRan[cycleId];
  return at === undefined
    ? null
    : { label: `Ran ${shortDate(at, now)}`, tone: 'grey' };
}

export type RunButtonInfo = {
  label: 'Start run' | 'Resume run' | 'View last run';
  enabled: boolean;
  reason?: string;
  /**
   * What starting this run would throw away (another cycle's run in progress,
   * or a run that cannot be read), or null when nothing is lost. When set, the
   * start must be confirmed.
   */
  replaces: string | null;
  /**
   * "Start over", offered when this cycle owns the run: it replaces that run
   * with a fresh one and must be confirmed.
   */
  startOver: { enabled: boolean; reason?: string } | null;
};

/**
 * There is one run. This cycle either owns it (Resume while it is going, View
 * last run once it is over) or can start a new one, which replaces whatever run
 * there is. A new run needs a ready cycle (`notReadyReason` says why not; leave
 * it out when ready). Resuming never does: the run's plan is frozen.
 */
export function runButtonFor(
  status: RunStatus,
  planSize: number,
  thisCycleId: string,
  names: Record<string, string>,
  notReadyReason?: string,
): RunButtonInfo {
  // Why a fresh run cannot be started right now, if it cannot.
  const cannotStart =
    planSize === 0 ? 'Add at least one course first' : notReadyReason;
  const startOver = cannotStart
    ? { enabled: false, reason: cannotStart }
    : { enabled: true };

  const { run } = status;
  if (run?.cycleId === thisCycleId) {
    return {
      label: run.status === 'running' ? 'Resume run' : 'View last run',
      enabled: true,
      replaces: null,
      startOver,
    };
  }

  const replaces = status.unreadable
    ? 'The saved run could not be read. Starting this run replaces it.'
    : run?.status === 'running'
      ? `The run in progress for ${names[run.cycleId] ?? 'another cycle'} will be lost.`
      : null;
  return {
    label: 'Start run',
    enabled: cannotStart === undefined,
    ...(cannotStart ? { reason: cannotStart } : {}),
    replaces,
    startOver: null,
  };
}

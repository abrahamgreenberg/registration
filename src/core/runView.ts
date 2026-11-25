// Pure: what the run chip and the run button say for a cycle.

export type RunInfo = {
  status: 'running' | 'finished' | 'ended';
  startedAt: number;
  endedAt: number | null;
  /** The record exists but could not be read. */
  unreadable: boolean;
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

export function runChipFor(
  info: RunInfo | undefined,
  now: number,
): RunChipInfo | null {
  if (!info) return null;
  if (info.unreadable) return { label: 'Run unreadable', tone: 'grey' };
  if (info.status === 'running')
    return { label: 'Run in progress', tone: 'blue' };
  return {
    label: `Ran ${shortDate(info.endedAt ?? info.startedAt, now)}`,
    tone: 'grey',
  };
}

/** The cycle whose run is active, when it is not the cycle being asked about. */
export type OtherRun = { name: string; running: boolean };

export function otherRunFor(
  activeCycleId: string | null,
  thisCycleId: string,
  runs: Record<string, RunInfo>,
  names: Record<string, string>,
): OtherRun | undefined {
  if (activeCycleId === null || activeCycleId === thisCycleId) return undefined;
  return {
    name: names[activeCycleId] ?? 'another cycle',
    running: runs[activeCycleId]?.status === 'running',
  };
}

export type RunButtonInfo = {
  label: 'Start run' | 'Resume run' | 'View last run';
  enabled: boolean;
  reason?: string;
  /**
   * True when a run already exists (in progress, finished or ended): the
   * menu offers "Start over", which replaces it and must be confirmed.
   */
  needsRestartConfirm: boolean;
  /** "Start over", when one is offered. */
  startOver: { enabled: boolean; reason?: string } | null;
};

/**
 * Runs are independent: each cycle has its own, and starting one never stops
 * another. `activeCycleId` is only the run the panel is showing.
 *
 * A new run, or one that replaces an old run, needs a ready cycle
 * (`notReadyReason` says why not; leave it out when ready). Resuming a run that
 * already exists never does: its plan is frozen.
 */
export function runButtonFor(
  info: RunInfo | undefined,
  planSize: number,
  activeCycleId: string | null,
  thisCycleId: string,
  other?: OtherRun,
  notReadyReason?: string,
): RunButtonInfo {
  const otherActive =
    activeCycleId !== null && activeCycleId !== thisCycleId ? other : undefined;

  if (info?.unreadable) {
    return {
      label: 'View last run',
      enabled: false,
      reason: 'This run could not be read',
      needsRestartConfirm: false,
      startOver: null,
    };
  }

  // Why a fresh run cannot be started right now, if it cannot.
  const cannotStart =
    planSize === 0
      ? 'Add at least one course first'
      : notReadyReason !== undefined
        ? notReadyReason
        : undefined;
  const startOver = cannotStart
    ? { enabled: false, reason: cannotStart }
    : { enabled: true };

  // A run already exists for this cycle. It uses its frozen plan, so an edited
  // or emptied plan does not matter.
  if (info?.status === 'running') {
    return {
      label: 'Resume run',
      enabled: true,
      needsRestartConfirm: true,
      startOver,
    };
  }

  if (info) {
    // The panel shows one run at a time, so another cycle's run in the panel
    // blocks viewing this one. Resuming that run (or ending it) frees it.
    const blocked = otherActive
      ? otherActive.running
        ? `The panel is following the run for ${otherActive.name}`
        : `The panel is showing the last run for ${otherActive.name}`
      : undefined;
    return {
      label: 'View last run',
      enabled: blocked === undefined,
      ...(blocked ? { reason: blocked } : {}),
      needsRestartConfirm: true,
      startOver,
    };
  }

  return {
    label: 'Start run',
    enabled: cannotStart === undefined,
    ...(cannotStart ? { reason: cannotStart } : {}),
    needsRestartConfirm: false,
    startOver: null,
  };
}

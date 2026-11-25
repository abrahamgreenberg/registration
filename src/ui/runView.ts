import { attemptLabel } from '../core/describe';
import {
  groupKey,
  groupNeed,
  type Outcome,
  previewOutcome,
  type RunState,
  replay,
  type Status,
} from '../core/engine';
import type { RunSummary } from '../core/run';
import type { Run } from '../core/runSchema';
import type { Attempt, Plan } from '../core/schema';
import type { ActionResult } from '../messaging/protocol';

// Pure helpers for the run panel: wording and small calculations only.

export const OUTCOME_NAMES: Record<Outcome, string> = {
  R: 'Registered',
  W: 'Waitlisted',
  F: 'Full',
  X: 'Skip',
};

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "3 of 9 left": open attempts, out of all of them. */
export function remainingText(plan: Plan, state: RunState): string {
  const total = plan.attempts.length;
  if (state.finished) return `All ${total} done`;
  const left = plan.attempts.filter(
    (a) => state.byId[a.id]?.status === 'open',
  ).length;
  return `${left} of ${total} left`;
}

const labelsOf = (plan: Plan, ids: string[]) =>
  plan.attempts.filter((a) => ids.includes(a.id)).map(attemptLabel);

/**
 * One plain sentence per outcome for the next course, worked out from where
 * the run is now (so it never claims to drop something already dropped).
 */
export function outcomeLines(
  plan: Plan,
  state: RunState,
  attempt: Attempt,
): Record<Outcome, string> {
  const dropsOf = (outcome: Outcome) =>
    labelsOf(plan, previewOutcome(plan, state, attempt.id, outcome).retires);

  const key = groupKey(attempt);
  const need = groupNeed(plan, key);
  const held = (state.held[key] ?? 0) + 1;
  const group = plan.groups.find((g) => g.id === attempt.groupId);

  const r = dropsOf('R');
  let R = 'Registered: nothing else is dropped.';
  if (r.length > 0) R = `Registered: drops ${joinNames(r)}.`;
  else if (group && need > 1) {
    R = `Registered: counts ${Math.min(held, need)} of ${need} for ${group.name}.`;
  }

  const w = dropsOf('W');
  let W: string;
  if (attempt.onWaitlisted === 'keep') {
    W = group
      ? `Waitlisted: keeps trying the others in ${group.name}.`
      : 'Waitlisted: nothing else changes.';
  } else if (w.length > 0) {
    W = `Waitlisted: counts as held, so ${joinNames(w)} are dropped.`;
  } else {
    W = 'Waitlisted: counts as held.';
  }

  const retried = state.byId[attempt.id]?.retryPending === true;
  const F =
    attempt.onFull === 'retryOnce' && !retried
      ? 'Full: tried once more after the rest.'
      : 'Full: moves on to the next course.';

  return { R, W, F, X: 'Skip: moves on and is not offered again.' };
}

const GENERIC_FAILURE =
  'Something went wrong. Try again, or reload the extension from chrome://extensions.';

/**
 * The words to show for a failed action. The service worker's messages for
 * most failures are already plain; the rest are replaced so no error code or
 * internal detail ever reaches the screen.
 */
export function friendlyMessage(result: ActionResult): string {
  switch (result.code) {
    case 'run_unreadable':
      return 'This run could not be read. Your plan is untouched.';
    case 'rejected':
      return "That outcome couldn't be recorded. Check the panel.";
    case 'error':
      return GENERIC_FAILURE;
    default:
      return result.message;
  }
}

/** A short message to show after an action, or null for none. */
export function noticeFor(
  result: ActionResult,
  crnToCopyByHand: string | null,
): string | null {
  if (result.code === 'ignored_duplicate') return null;
  if (result.copied === false) {
    return crnToCopyByHand
      ? `Could not copy. Copy this CRN by hand: ${crnToCopyByHand}`
      : 'Could not copy.';
  }
  if (result.ok) return null;
  return friendlyMessage(result);
}

const PAST: Record<Outcome, string> = {
  R: 'Registered',
  W: 'Waitlisted',
  F: 'Full',
  X: 'Skipped',
};

/** What a screen reader hears after an outcome from the panel. */
export function announceApply(input: {
  outcome: Outcome;
  label: string;
  dropped: string[];
  next: { label: string; crn: string } | null;
  copied: boolean | undefined;
}): string {
  const parts = [`${PAST[input.outcome]} ${input.label}.`];
  if (input.dropped.length > 0) {
    parts.push(`Dropped ${joinNames(input.dropped)}.`);
  }
  parts.push(
    input.next
      ? `Next up: ${input.next.label}, ${input.next.crn}.`
      : 'Run finished.',
  );
  if (input.copied === true) parts.push('Copied.');
  if (input.copied === false) parts.push('Could not copy.');
  return parts.join(' ');
}

/** What a screen reader hears when the run changed without the panel's help. */
export function announceChange(prev: Run, next: Run): string | null {
  const nextAttempt = (run: Run, state: RunState) =>
    run.plan.attempts.find((a) => a.id === state.nextUp) ?? null;
  const before = replay(prev.plan, prev.events);
  const after = replay(next.plan, next.events);
  const upNext = nextAttempt(next, after);
  const tail = upNext
    ? `Next up: ${attemptLabel(upNext)}, ${upNext.crn}.`
    : 'Run finished.';

  if (next.events.length > prev.events.length) {
    const event = next.events[next.events.length - 1];
    const acted = next.plan.attempts.find((a) => a.id === event?.attemptId);
    if (!event || !acted) return null;
    const dropped = next.plan.attempts
      .filter(
        (a) =>
          after.byId[a.id]?.status === 'retired' &&
          before.byId[a.id]?.status !== 'retired',
      )
      .map(attemptLabel);
    return announceApply({
      outcome: event.outcome,
      label: attemptLabel(acted),
      dropped,
      next: upNext ? { label: attemptLabel(upNext), crn: upNext.crn } : null,
      copied: undefined,
    });
  }
  if (next.events.length < prev.events.length) {
    return `Undid the last outcome. ${tail}`;
  }
  return null;
}

/** Status words and what to show for each in the queue. */
const STATUS_TEXT: Record<Status, string> = {
  open: 'Open',
  registered: 'Registered',
  waitlisted: 'Waitlisted',
  full: 'Full',
  skipped: 'Skipped',
  retired: 'Dropped',
};

export type QueueKind = 'next' | Status;

export type QueueRow = {
  id: string;
  rank: number;
  label: string;
  crn: string;
  kind: QueueKind;
  /** The status word shown in the chip. */
  statusText: string;
  /** "dropped by CS 101 · 12345", for a dropped attempt. */
  droppedBy: string | null;
  /** Dropped while waitlisted: release it on the school's site. */
  release: boolean;
  /** Full once on a retry rule; its second try is still to come. */
  secondTry: boolean;
};

/** Every attempt in rank order, with what the queue shows for each. */
export function queueRows(run: Run, state: RunState): QueueRow[] {
  const byId = new Map(run.plan.attempts.map((a) => [a.id, a]));
  return run.plan.attempts.map((attempt, i) => {
    const s = state.byId[attempt.id];
    const status: Status = s?.status ?? 'open';
    const isNext = state.nextUp === attempt.id;
    const by = s?.retiredBy ? byId.get(s.retiredBy) : undefined;
    const retry = status === 'open' && s?.retryPending === true;
    return {
      id: attempt.id,
      rank: i + 1,
      label: attemptLabel(attempt),
      crn: attempt.crn,
      kind: isNext ? 'next' : status,
      statusText: isNext ? 'Next' : STATUS_TEXT[status],
      droppedBy:
        status === 'retired'
          ? `dropped by ${by ? attemptLabel(by) : 'a rule'}`
          : null,
      release: status === 'retired' && s?.dropWaitlist === true,
      secondTry: retry,
    };
  });
}

export type SummarySection = {
  key: 'registered' | 'waitlisted' | 'release' | 'full' | 'skipped' | 'untried';
  title: string;
  items: Array<{ label: string; crn: string; note: string | null }>;
  /** Needs attention: the user has something to do on the school's site. */
  urgent: boolean;
};

/** The non-empty lists the finished-run card shows, in order. */
export function summarySections(summary: RunSummary): SummarySection[] {
  const plain = (attempts: Attempt[]) =>
    attempts.map((a) => ({ label: attemptLabel(a), crn: a.crn, note: null }));
  const releaseIds = new Set(summary.dropWaitlists.map((a) => a.id));
  const notTried = [
    ...summary.retired
      .filter(({ attempt }) => !releaseIds.has(attempt.id))
      .map(({ attempt, by }) => ({
        label: attemptLabel(attempt),
        crn: attempt.crn,
        note: `dropped by ${by ? attemptLabel(by) : 'a rule'}`,
      })),
    ...plain(summary.untried),
  ];
  const sections: SummarySection[] = [
    {
      key: 'registered',
      title: 'Registered',
      items: plain(summary.registered),
      urgent: false,
    },
    {
      key: 'waitlisted',
      title: 'Waitlisted',
      items: plain(summary.waitlisted),
      urgent: false,
    },
    {
      key: 'release',
      title: 'Release these waitlists on the school’s site',
      items: summary.retired
        .filter(({ attempt }) => releaseIds.has(attempt.id))
        .map(({ attempt, by }) => ({
          label: attemptLabel(attempt),
          crn: attempt.crn,
          note: `dropped by ${by ? attemptLabel(by) : 'a rule'}`,
        })),
      urgent: true,
    },
    { key: 'full', title: 'Full', items: plain(summary.full), urgent: false },
    {
      key: 'skipped',
      title: 'Skipped',
      items: plain(summary.skipped),
      urgent: false,
    },
    { key: 'untried', title: 'Not tried', items: notTried, urgent: false },
  ];
  return sections.filter((s) => s.items.length > 0);
}

/** "Plan frozen at 6:58 AM", in the browser's time zone. */
export function frozenText(startedAt: number): string {
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(startedAt));
  return `Plan frozen at ${time}`;
}

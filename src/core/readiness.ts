import type { Cycle, Plan } from './schema';

/** A small, stable hash of a string (FNV-1a, 32 bits) as 8 hex digits. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Identifies what a dry run rehearsed: the courses, their order, groups, needs
 * and rules. It uses CRNs and group names rather than ids, so it only changes
 * when the plan itself changes.
 */
export function planFingerprint(plan: Plan): string {
  const groupName = (id: string | null) =>
    id === null ? null : (plan.groups.find((g) => g.id === id)?.name ?? null);
  const crnOf = (id: string) => plan.attempts.find((a) => a.id === id)?.crn;
  const shape = {
    a: plan.attempts.map((a) => [
      a.crn,
      groupName(a.groupId),
      a.onWaitlisted,
      a.onFull,
      a.onRegistered.alsoRetire.map(crnOf),
    ]),
    g: plan.groups.map((g) => [g.name, g.need]),
  };
  return hash(JSON.stringify(shape));
}

export type ChecklistItemId = 'courses' | 'dryRun' | 'reminders';

export type ChecklistItem = {
  id: ChecklistItemId;
  label: string;
  /** What the person should do, in one short sentence. */
  help: string;
  done: boolean;
  /** True when the person ticks it; false when the app does. */
  manual: boolean;
  /** Why a manual tick is not available yet, if so. */
  blockedReason?: string;
  /** Extra line when something is out of date. */
  note?: string;
};

export type Readiness = {
  items: ChecklistItem[];
  doneCount: number;
  ready: boolean;
};

/** The ready-for-registration-day checklist, worked out from the cycle and plan. */
export function readiness(cycle: Cycle, plan: Plan): Readiness {
  const hasCourses = plan.attempts.length > 0;
  const rehearsed = cycle.checklist.dryRunFingerprint;
  const dryRunDone = hasCourses && rehearsed === planFingerprint(plan);

  const items: ChecklistItem[] = [
    {
      id: 'courses',
      label: 'Added all your courses',
      help: 'Every course you want to try for is in the list, in the order you want to try them.',
      done: hasCourses && cycle.checklist.coursesAdded,
      manual: true,
      ...(hasCourses
        ? {}
        : { blockedReason: 'Add at least one course first.' }),
    },
    {
      id: 'dryRun',
      label: 'Done a dry run',
      help: 'Rehearse the whole list in the side panel and answer for every course. Nothing is saved except that you did it.',
      done: dryRunDone,
      manual: false,
      ...(rehearsed !== null && !dryRunDone && hasCourses
        ? { note: 'Your courses or rules changed since. Run it again.' }
        : {}),
    },
    {
      id: 'reminders',
      label: 'Set a reminder for opening time',
      help: 'In your phone or calendar, not here. The extension never sends reminders.',
      done: cycle.checklist.remindersSet,
      manual: true,
    },
  ];
  const doneCount = items.filter((i) => i.done).length;
  return { items, doneCount, ready: doneCount === items.length };
}

/**
 * Why a new run cannot start yet, in one short line, or undefined when the
 * cycle is ready.
 */
export function notReadyReason(result: Readiness): string | undefined {
  if (result.ready) return undefined;
  const left = result.items.length - result.doneCount;
  return `Not ready yet: ${left === 1 ? '1 step' : `${left} steps`} left on the checklist`;
}

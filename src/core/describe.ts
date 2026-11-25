import { initialState, previewOutcome } from './engine';
import type { Attempt, Plan } from './schema';

export type AttemptDescription = {
  onR: string;
  onW: string;
  onF: string;
  groupLine: string | null;
};

/** "CS 101 · 12345", or just the CRN when there is no code. */
export function attemptLabel(attempt: Pick<Attempt, 'code' | 'crn'>): string {
  const code = attempt.code.trim();
  return code === '' ? attempt.crn : `${code} · ${attempt.crn}`;
}

const MAX_NAMES = 3;

/** "A", "A and B", "A, B and C", or "A, B, C and 2 more". */
function nameList(labels: string[]): string {
  if (labels.length <= MAX_NAMES) {
    return labels.length <= 1
      ? (labels[0] ?? '')
      : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
  }
  const rest = labels.length - MAX_NAMES;
  return `${labels.slice(0, MAX_NAMES).join(', ')} and ${rest} more`;
}

export function describeAttempt(
  plan: Plan,
  attemptId: string,
): AttemptDescription {
  const attempt = plan.attempts.find((a) => a.id === attemptId);
  if (!attempt) {
    throw new Error(`Unknown attempt: ${attemptId}`);
  }

  const group = attempt.groupId
    ? plan.groups.find((g) => g.id === attempt.groupId)
    : undefined;
  const grouped = attempt.groupId !== null;
  const groupName = group?.name ?? 'this group';
  const need = group?.need ?? 1;
  const members = grouped
    ? plan.attempts.filter((a) => a.groupId === attempt.groupId)
    : [attempt];

  const start = initialState(plan);
  const labelsOf = (ids: string[], inGroup: boolean) =>
    plan.attempts
      .filter(
        (a) =>
          ids.includes(a.id) &&
          (a.groupId === attempt.groupId && grouped) === inGroup,
      )
      .map(attemptLabel);

  // --- Registered ---------------------------------------------------------
  const r = previewOutcome(plan, start, attempt.id, 'R');
  const rGroup = labelsOf(r.retires, true);
  const rExtra = labelsOf(r.retires, false);
  const extraClause = (lead: string) =>
    `${lead} ${nameList(rExtra)} (set to drop with this one)`;
  let onR: string;
  if (grouped && need > 1) {
    onR = `Registered: counts 1 of ${need} for ${groupName}. Once ${need} are held, the rest are dropped.`;
    if (rExtra.length > 0) onR += ` ${extraClause('Also drops')}.`;
  } else if (rGroup.length > 0) {
    onR = `Registered: drops ${nameList(rGroup)} (same requirement, ${groupName})`;
    onR +=
      rExtra.length > 0
        ? `, and ${nameList(rExtra)} (set to drop with this one).`
        : '.';
  } else if (rExtra.length > 0) {
    onR = `Registered: ${extraClause('drops')}.`;
  } else {
    onR = 'Registered: nothing else is dropped.';
  }

  // --- Waitlisted ---------------------------------------------------------
  let onW: string;
  if (attempt.onWaitlisted === 'keep') {
    onW = grouped
      ? `Waitlisted: keeps trying the others in ${groupName}.`
      : 'Waitlisted: nothing else changes.';
  } else if (grouped && need > 1) {
    onW = `Waitlisted: counts as held (1 of ${need}).`;
  } else {
    const w = previewOutcome(plan, start, attempt.id, 'W');
    onW =
      w.retires.length > 0
        ? `Waitlisted: counts as held, so the rest of ${groupName} are dropped.`
        : 'Waitlisted: counts as held.';
  }

  // --- Full ---------------------------------------------------------------
  const onF =
    attempt.onFull === 'retryOnce'
      ? 'Full: moves on, and is tried once more after the rest.'
      : 'Full: moves on to the next course.';

  return {
    onR,
    onW,
    onF,
    groupLine: grouped
      ? `${group?.name ?? 'Group'}, needs ${need} of ${members.length}`
      : null,
  };
}

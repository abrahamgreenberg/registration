import { addAttempt, emptyPlan } from '../plan';
import type { Attempt, Group, Plan } from '../schema';

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

export function planWith(
  rows: { crn: string; groupName?: string }[],
  cycleId = 'c1',
): Plan {
  return rows.reduce((p, r) => addAttempt(p, r), emptyPlan(cycleId));
}

/** Indexed access that fails loudly instead of returning undefined. */
export function at(plan: Plan, index: number): Attempt {
  const a = plan.attempts[index];
  if (!a) throw new Error(`No attempt at index ${index}`);
  return a;
}

export function grp(plan: Plan, index: number): Group {
  const g = plan.groups[index];
  if (!g) throw new Error(`No group at index ${index}`);
  return g;
}

type AttemptSpec = Partial<Omit<Attempt, 'id'>> & { id: string };

/** Builds a plan directly, so rule fields and group needs can be set. */
export function mkPlan(
  specs: AttemptSpec[],
  groups: { id: string; name?: string; need?: number }[] = [],
): Plan {
  return {
    cycleId: 'c',
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name ?? g.id,
      need: g.need ?? 1,
    })),
    attempts: specs.map((s, i) => ({
      crn: String(10001 + i),
      code: '',
      title: '',
      groupId: null,
      note: '',
      onRegistered: { alsoRetire: [] },
      onWaitlisted: 'keep',
      onFull: 'next',
      ...s,
    })),
  };
}

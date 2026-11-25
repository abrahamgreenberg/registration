import { newId } from './ids';
import { CRN_PATTERN, MAX_GROUP_NAME } from './limits';
import type { Attempt, Group, Plan } from './schema';

export type AddAttemptInput = {
  crn: string;
  code?: string;
  title?: string;
  groupName?: string;
};

/** `groupName: ''` means ungrouped; `undefined` means leave the group alone. */
export type AttemptPatch = Partial<Omit<Attempt, 'id' | 'groupId'>> & {
  groupName?: string;
};

export function emptyPlan(cycleId: string): Plan {
  return { cycleId, groups: [], attempts: [] };
}

const normalize = (s: string) => s.trim().toLowerCase();

/** Finds a group by name (case-insensitive) or creates one with need 1. */
function resolveGroup(
  groups: Group[],
  name: string,
): { groups: Group[]; groupId: string | null } {
  const trimmed = name.trim();
  if (trimmed === '') return { groups, groupId: null };
  const existing = groups.find((g) => normalize(g.name) === normalize(trimmed));
  if (existing) return { groups, groupId: existing.id };
  const created: Group = { id: newId(), name: trimmed, need: 1 };
  return { groups: [...groups, created], groupId: created.id };
}

/** How many attempts are in each group. */
function groupSizes(plan: Plan): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const a of plan.attempts) {
    if (a.groupId !== null) {
      sizes.set(a.groupId, (sizes.get(a.groupId) ?? 0) + 1);
    }
  }
  return sizes;
}

/**
 * Removes groups with no attempts and lowers any need that is now bigger than
 * its group. Returns the same plan object if nothing had to change.
 */
function normalizeGroups(plan: Plan): Plan {
  const sizes = groupSizes(plan);
  let changed = false;
  const groups: Group[] = [];
  for (const g of plan.groups) {
    const size = sizes.get(g.id);
    if (size === undefined) {
      changed = true;
      continue;
    }
    if (g.need > size) {
      changed = true;
      groups.push({ ...g, need: size });
    } else {
      groups.push(g);
    }
  }
  return changed ? { ...plan, groups } : plan;
}

export function addAttempt(plan: Plan, input: AddAttemptInput): Plan {
  const { groups, groupId } = resolveGroup(plan.groups, input.groupName ?? '');
  const attempt: Attempt = {
    id: newId(),
    crn: input.crn.trim(),
    code: input.code ?? '',
    title: input.title ?? '',
    groupId,
    note: '',
    onRegistered: { alsoRetire: [] },
    onWaitlisted: 'keep',
    onFull: 'next',
  };
  return { ...plan, groups, attempts: [...plan.attempts, attempt] };
}

/** An unknown attemptId returns the plan unchanged. */
export function updateAttempt(
  plan: Plan,
  attemptId: string,
  patch: AttemptPatch,
): Plan {
  if (!plan.attempts.some((a) => a.id === attemptId)) return plan;
  const { groupName, ...fields } = patch;
  let groups = plan.groups;
  let groupId: string | null | undefined;
  if (groupName !== undefined) {
    ({ groups, groupId } = resolveGroup(plan.groups, groupName));
  }
  const attempts = plan.attempts.map((a) => {
    if (a.id !== attemptId) return a;
    const next = { ...a, ...fields };
    if (groupId !== undefined) next.groupId = groupId;
    return next;
  });
  return normalizeGroups({ ...plan, groups, attempts });
}

export type RulePatch = {
  onWaitlisted?: Attempt['onWaitlisted'];
  onFull?: Attempt['onFull'];
  note?: string;
};

/** Sets outcome rules and the note. Omitted fields stay as they are. */
export function setAttemptRules(
  plan: Plan,
  attemptId: string,
  patch: RulePatch,
): Plan {
  if (!plan.attempts.some((a) => a.id === attemptId)) return plan;
  const fields: RulePatch = {};
  if (patch.onWaitlisted !== undefined)
    fields.onWaitlisted = patch.onWaitlisted;
  if (patch.onFull !== undefined) fields.onFull = patch.onFull;
  if (patch.note !== undefined) fields.note = patch.note;
  return {
    ...plan,
    attempts: plan.attempts.map((a) =>
      a.id === attemptId ? { ...a, ...fields } : a,
    ),
  };
}

/**
 * Replaces the attempt's "also drop these when I register" list. Its own id,
 * ids that are not in the plan and duplicates are removed; order is kept.
 */
export function setAlsoRetire(
  plan: Plan,
  attemptId: string,
  ids: string[],
): Plan {
  if (!plan.attempts.some((a) => a.id === attemptId)) return plan;
  const present = new Set(plan.attempts.map((a) => a.id));
  const clean = [...new Set(ids)].filter(
    (id) => id !== attemptId && present.has(id),
  );
  return {
    ...plan,
    attempts: plan.attempts.map((a) =>
      a.id === attemptId ? { ...a, onRegistered: { alsoRetire: clean } } : a,
    ),
  };
}

/**
 * An unknown attemptId returns the plan unchanged. The id is also removed
 * from every other attempt's alsoRetire list.
 */
export function removeAttempt(plan: Plan, attemptId: string): Plan {
  if (!plan.attempts.some((a) => a.id === attemptId)) return plan;
  return normalizeGroups({
    ...plan,
    attempts: plan.attempts
      .filter((a) => a.id !== attemptId)
      .map((a) =>
        a.onRegistered.alsoRetire.includes(attemptId)
          ? {
              ...a,
              onRegistered: {
                alsoRetire: a.onRegistered.alsoRetire.filter(
                  (id) => id !== attemptId,
                ),
              },
            }
          : a,
      ),
  });
}

/** Moves the attempt so it ends at `toIndex` (clamped into range). */
export function moveAttempt(
  plan: Plan,
  attemptId: string,
  toIndex: number,
): Plan {
  const from = plan.attempts.findIndex((a) => a.id === attemptId);
  if (from === -1) return plan;
  const last = plan.attempts.length - 1;
  const target = Number.isNaN(toIndex) ? from : Math.trunc(toIndex);
  const to = Math.min(Math.max(target, 0), last);
  const attempts = [...plan.attempts];
  const [moved] = attempts.splice(from, 1);
  if (moved === undefined) return plan;
  attempts.splice(to, 0, moved);
  return { ...plan, attempts };
}

/** Ids of every attempt whose CRN appears more than once in the plan. */
export function findDuplicateCrns(plan: Plan): Set<string> {
  const counts = new Map<string, number>();
  for (const a of plan.attempts)
    counts.set(a.crn, (counts.get(a.crn) ?? 0) + 1);
  return new Set(
    plan.attempts.filter((a) => (counts.get(a.crn) ?? 0) > 1).map((a) => a.id),
  );
}

/** Existing group names starting with `prefix` (case-insensitive). */
export function groupSuggestions(plan: Plan, prefix: string): string[] {
  const p = normalize(prefix);
  return plan.groups
    .map((g) => g.name)
    .filter((name) => normalize(name).startsWith(p));
}

/**
 * Copies a plan into another cycle with fresh attempt and group ids.
 * Order and rules are kept; groupId and onRegistered.alsoRetire are remapped
 * to the new ids (alsoRetire entries that match no attempt are dropped).
 */
export function copyPlan(plan: Plan, newCycleId: string): Plan {
  const groupIds = new Map(plan.groups.map((g) => [g.id, newId()]));
  const attemptIds = new Map(plan.attempts.map((a) => [a.id, newId()]));
  return {
    cycleId: newCycleId,
    groups: plan.groups.map((g) => ({
      ...g,
      id: groupIds.get(g.id) as string,
    })),
    attempts: plan.attempts.map((a) => ({
      ...a,
      id: attemptIds.get(a.id) as string,
      groupId: a.groupId === null ? null : (groupIds.get(a.groupId) ?? null),
      onRegistered: {
        alsoRetire: a.onRegistered.alsoRetire
          .map((id) => attemptIds.get(id))
          .filter((id): id is string => id !== undefined),
      },
    })),
  };
}

export type CrnResult =
  | { ok: true; value: string }
  | { ok: false; message: 'CRNs are 5 digits' };

export function validateCrn(raw: string): CrnResult {
  const value = raw.trim();
  return CRN_PATTERN.test(value)
    ? { ok: true, value }
    : { ok: false, message: 'CRNs are 5 digits' };
}

export type RenameResult =
  | { ok: true; plan: Plan }
  | { ok: false; message: string };

/** Renames a group. A name another group already has is an error, not a merge. */
export function renameGroup(
  plan: Plan,
  groupId: string,
  name: string,
): RenameResult {
  if (!plan.groups.some((g) => g.id === groupId)) {
    return { ok: false, message: 'Group not found' };
  }
  const trimmed = name.trim();
  if (trimmed === '') return { ok: false, message: 'Group name is required' };
  if (trimmed.length > MAX_GROUP_NAME) {
    return {
      ok: false,
      message: `Group name must be ${MAX_GROUP_NAME} characters or fewer`,
    };
  }
  const clash = plan.groups.some(
    (g) => g.id !== groupId && normalize(g.name) === normalize(trimmed),
  );
  if (clash) {
    return { ok: false, message: 'A group with that name already exists' };
  }
  return {
    ok: true,
    plan: {
      ...plan,
      groups: plan.groups.map((g) =>
        g.id === groupId ? { ...g, name: trimmed } : g,
      ),
    },
  };
}

/** Sets how many of the group must be held; clamped to 1..group size. */
export function setGroupNeed(plan: Plan, groupId: string, need: number): Plan {
  if (!plan.groups.some((g) => g.id === groupId) || Number.isNaN(need)) {
    return plan;
  }
  const size = Math.max(1, groupSizes(plan).get(groupId) ?? 1);
  const next = Math.min(Math.max(Math.trunc(need), 1), size);
  return {
    ...plan,
    groups: plan.groups.map((g) =>
      g.id === groupId ? { ...g, need: next } : g,
    ),
  };
}

/** Removes the group; its attempts stay where they are, with no group. */
export function ungroup(plan: Plan, groupId: string): Plan {
  if (!plan.groups.some((g) => g.id === groupId)) return plan;
  return {
    ...plan,
    groups: plan.groups.filter((g) => g.id !== groupId),
    attempts: plan.attempts.map((a) =>
      a.groupId === groupId ? { ...a, groupId: null } : a,
    ),
  };
}

const GROUP_COLOR_COUNT = 6;

/**
 * Color index 0..5 for each group that has attempts, in order of first
 * appearance in the ranked list. Shared by the table and the panel.
 */
export function groupColorIndexes(plan: Plan): Map<string, number> {
  const colors = new Map<string, number>();
  for (const a of plan.attempts) {
    if (a.groupId !== null && !colors.has(a.groupId)) {
      colors.set(a.groupId, colors.size % GROUP_COLOR_COUNT);
    }
  }
  return colors;
}

export type GroupInfo = {
  id: string;
  name: string;
  colorIndex: number;
  need: number;
  size: number;
  attemptIds: string[];
};

/** One entry per group, in order of first appearance. */
export function groupSummary(plan: Plan): GroupInfo[] {
  const colors = groupColorIndexes(plan);
  const byId = new Map(plan.groups.map((g) => [g.id, g]));
  const out: GroupInfo[] = [];
  for (const [id, colorIndex] of colors) {
    const g = byId.get(id);
    if (!g) continue;
    const attemptIds = plan.attempts
      .filter((a) => a.groupId === id)
      .map((a) => a.id);
    out.push({
      id,
      name: g.name,
      colorIndex,
      need: g.need,
      size: attemptIds.length,
      attemptIds,
    });
  }
  return out;
}

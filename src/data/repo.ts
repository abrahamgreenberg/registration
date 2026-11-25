import { browser } from 'wxt/browser';
import { z } from 'zod';
import type { BackupEntry, ImportPlan } from '../core/backup';
import { newId } from '../core/ids';
import { copyPlan, emptyPlan } from '../core/plan';
import { Cycle, Plan } from '../core/schema';
import { backupMetaKey, cycleKey, indexKey, isCycleKey, planKey } from './keys';
import { ensureSchema } from './migrations';

const Index = z.object({ cycleIds: z.array(z.string()) });

const BackupMeta = z.object({
  lastExportAt: z.number().nullable().default(null),
});
export type BackupMeta = z.infer<typeof BackupMeta>;

export type NewCycleInput = Pick<
  Cycle,
  'name' | 'kind' | 'opensAt' | 'timeZone'
> & { copyFromId?: string };

export type CyclePatch = Partial<
  Pick<Cycle, 'name' | 'kind' | 'opensAt' | 'timeZone'>
> & { checklist?: Partial<Cycle['checklist']> };

const area = () => browser.storage.local;

// Serializes writes made from this page so index read-modify-write cycles
// cannot interleave.
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readIndex(): Promise<string[]> {
  await ensureSchema(area());
  const raw = (await area().get(indexKey()))[indexKey()];
  if (raw === undefined) return [];
  const parsed = Index.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `The "${indexKey()}" record is unreadable. Nothing was changed.`,
    );
  }
  return parsed.data.cycleIds;
}

export async function listCycles(): Promise<{
  cycles: Cycle[];
  unreadable: string[];
}> {
  await ensureSchema(area());
  const indexRaw = (await area().get(indexKey()))[indexKey()];
  if (indexRaw === undefined) return { cycles: [], unreadable: [] };
  const index = Index.safeParse(indexRaw);
  if (!index.success) {
    console.warn(`Skipping unreadable record "${indexKey()}"`, index.error);
    return { cycles: [], unreadable: [indexKey()] };
  }
  const keys = index.data.cycleIds.map(cycleKey);
  const records = keys.length > 0 ? await area().get(keys) : {};
  const cycles: Cycle[] = [];
  const unreadable: string[] = [];
  for (const key of keys) {
    const parsed = Cycle.safeParse(records[key]);
    if (parsed.success) {
      cycles.push(parsed.data);
    } else {
      console.warn(`Skipping unreadable record "${key}"`, parsed.error);
      unreadable.push(key);
    }
  }
  return { cycles, unreadable };
}

/** Null if the cycle is missing or unreadable (the latter is logged). */
export async function getCycle(id: string): Promise<Cycle | null> {
  await ensureSchema(area());
  const key = cycleKey(id);
  const raw = (await area().get(key))[key];
  if (raw === undefined) return null;
  const parsed = Cycle.safeParse(raw);
  if (!parsed.success) {
    console.warn(`Skipping unreadable record "${key}"`, parsed.error);
    return null;
  }
  return parsed.data;
}

/**
 * Returns an empty plan if none is stored. Throws if a stored plan is
 * unreadable, so a later save cannot overwrite it with an empty one.
 */
export async function getPlan(cycleId: string): Promise<Plan> {
  await ensureSchema(area());
  const key = planKey(cycleId);
  const raw = (await area().get(key))[key];
  if (raw === undefined) return emptyPlan(cycleId);
  const parsed = Plan.safeParse(raw);
  if (!parsed.success) {
    console.warn(`Unreadable record "${key}"`, parsed.error);
    throw new Error(`The plan record "${key}" is unreadable.`);
  }
  return parsed.data;
}

/**
 * Plans for several cycles in one read, for list screens. A missing plan is
 * empty; an unreadable one is also shown as empty here (and logged) but is
 * never written back.
 */
export async function getPlans(
  cycleIds: string[],
): Promise<Record<string, Plan>> {
  await ensureSchema(area());
  if (cycleIds.length === 0) return {};
  const keys = cycleIds.map(planKey);
  const records = await area().get(keys);
  const plans: Record<string, Plan> = {};
  for (const id of cycleIds) {
    const key = planKey(id);
    const raw = records[key];
    const parsed = raw === undefined ? undefined : Plan.safeParse(raw);
    if (parsed?.success) {
      plans[id] = parsed.data;
    } else {
      if (parsed)
        console.warn(`Skipping unreadable record "${key}"`, parsed.error);
      plans[id] = emptyPlan(id);
    }
  }
  return plans;
}

async function createCycleUnlocked(input: NewCycleInput): Promise<Cycle> {
  const ids = await readIndex();
  const now = Date.now();
  const cycle = Cycle.parse({
    id: newId(),
    name: input.name,
    kind: input.kind,
    opensAt: input.opensAt,
    timeZone: input.timeZone,
    createdAt: now,
    updatedAt: now,
  });
  let plan = emptyPlan(cycle.id);
  if (input.copyFromId !== undefined) {
    if ((await getCycle(input.copyFromId)) === null) {
      throw new Error(`Cannot copy from missing cycle ${input.copyFromId}`);
    }
    plan = copyPlan(await getPlan(input.copyFromId), cycle.id);
  }
  await area().set({
    [cycleKey(cycle.id)]: cycle,
    [planKey(cycle.id)]: plan,
    [indexKey()]: { cycleIds: [...ids, cycle.id] },
  });
  return cycle;
}

export function createCycle(input: NewCycleInput): Promise<Cycle> {
  return exclusive(() => createCycleUnlocked(input));
}

export function updateCycle(id: string, patch: CyclePatch): Promise<Cycle> {
  return exclusive(async () => {
    const current = await getCycle(id);
    if (!current) throw new Error(`Cycle ${id} not found`);
    const next = Cycle.parse({
      ...current,
      ...patch,
      checklist: { ...current.checklist, ...patch.checklist },
      updatedAt: Date.now(),
    });
    await area().set({ [cycleKey(id)]: next });
    return next;
  });
}

const COPY_SUFFIX = ' (copy)';

export function duplicateCycle(id: string): Promise<Cycle> {
  return exclusive(async () => {
    const source = await getCycle(id);
    if (!source) throw new Error(`Cycle ${id} not found`);
    const maxBase = 60 - COPY_SUFFIX.length;
    return createCycleUnlocked({
      name: `${source.name.slice(0, maxBase)}${COPY_SUFFIX}`,
      kind: source.kind,
      opensAt: source.opensAt,
      timeZone: source.timeZone,
      copyFromId: id,
    });
  });
}

/**
 * Updates the index first, then removes the records. If the second call
 * failed, the leftovers would be unlisted orphans rather than an index entry
 * pointing at nothing.
 */
export function deleteCycle(id: string): Promise<void> {
  return exclusive(async () => {
    const ids = await readIndex();
    await area().set({
      [indexKey()]: { cycleIds: ids.filter((i) => i !== id) },
    });
    await area().remove([cycleKey(id), planKey(id)]);
  });
}

/** Validates the plan, then writes it and bumps the cycle's updatedAt. */
export function savePlan(plan: Plan): Promise<void> {
  return exclusive(async () => {
    const valid = Plan.parse(plan);
    const cycle = await getCycle(valid.cycleId);
    if (!cycle) throw new Error(`Cycle ${valid.cycleId} not found`);
    await area().set({
      [planKey(valid.cycleId)]: valid,
      [cycleKey(valid.cycleId)]: { ...cycle, updatedAt: Date.now() },
    });
  });
}

/**
 * Every cycle with its plan, for a backup. Records that cannot be read are
 * listed (never fixed or deleted) and left out; a plan that cannot be read is
 * never replaced by an empty one.
 */
export async function readAllForBackup(): Promise<{
  entries: BackupEntry[];
  unreadable: string[];
}> {
  await ensureSchema(area());
  const indexRaw = (await area().get(indexKey()))[indexKey()];
  if (indexRaw === undefined) return { entries: [], unreadable: [] };
  const index = Index.safeParse(indexRaw);
  if (!index.success) {
    console.warn(`Skipping unreadable record "${indexKey()}"`, index.error);
    return { entries: [], unreadable: [indexKey()] };
  }
  const ids = index.data.cycleIds;
  const keys = ids.flatMap((id) => [cycleKey(id), planKey(id)]);
  const records = keys.length > 0 ? await area().get(keys) : {};
  const entries: BackupEntry[] = [];
  const unreadable: string[] = [];
  for (const id of ids) {
    const cycle = Cycle.safeParse(records[cycleKey(id)]);
    if (!cycle.success) {
      console.warn(`Skipping unreadable record "${cycleKey(id)}"`, cycle.error);
      unreadable.push(cycleKey(id));
      continue;
    }
    const rawPlan = records[planKey(id)];
    if (rawPlan === undefined) {
      entries.push({ cycle: cycle.data, plan: emptyPlan(id) });
      continue;
    }
    const plan = Plan.safeParse(rawPlan);
    if (!plan.success) {
      console.warn(`Skipping unreadable record "${planKey(id)}"`, plan.error);
      unreadable.push(planKey(id));
      continue;
    }
    entries.push({ cycle: cycle.data, plan: plan.data });
  }
  return { entries, unreadable };
}

/**
 * Writes an import in two steps. First one `set` with every new cycle and
 * plan record and the new index. Then, only when cycles are being replaced,
 * one `remove` for the records the new index no longer lists. The index is the
 * only source of truth for which cycles exist, so if the second step never
 * happens the leftovers are unlisted orphans and harmless.
 */
export function writeImport(plan: ImportPlan): Promise<void> {
  return exclusive(async () => {
    const existing = await readIndex();
    const removing = new Set(plan.removeCycleIds);

    // Validate everything before writing anything.
    const items: Record<string, unknown> = {};
    const imported: string[] = [];
    for (const { cycle, plan: cyclePlan } of plan.writes) {
      const validCycle = Cycle.parse(cycle);
      const validPlan = Plan.parse(cyclePlan);
      if (validPlan.cycleId !== validCycle.id) {
        throw new Error(
          `The plan for "${validCycle.name}" belongs to another cycle.`,
        );
      }
      items[cycleKey(validCycle.id)] = validCycle;
      items[planKey(validCycle.id)] = validPlan;
      if (!imported.includes(validCycle.id)) imported.push(validCycle.id);
    }

    const kept = existing.filter((id) => !removing.has(id));
    const ids = [...kept, ...imported.filter((id) => !kept.includes(id))];
    items[indexKey()] = { cycleIds: ids };
    await area().set(items);

    const listed = new Set(ids);
    const stale = plan.removeCycleIds.filter((id) => !listed.has(id));
    if (stale.length === 0) return;
    try {
      await area().remove(stale.flatMap((id) => [cycleKey(id), planKey(id)]));
    } catch (e) {
      console.warn(
        'Could not remove the replaced records; they are unlisted.',
        e,
      );
    }
  });
}

/** When the last backup file was saved. Unreadable or missing means never. */
export async function getBackupMeta(): Promise<BackupMeta> {
  await ensureSchema(area());
  const raw = (await area().get(backupMetaKey()))[backupMetaKey()];
  if (raw === undefined) return { lastExportAt: null };
  const parsed = BackupMeta.safeParse(raw);
  if (!parsed.success) {
    console.warn(
      `Ignoring unreadable record "${backupMetaKey()}"`,
      parsed.error,
    );
    return { lastExportAt: null };
  }
  return parsed.data;
}

export function setLastExport(timestamp: number): Promise<void> {
  return exclusive(async () => {
    await ensureSchema(area());
    await area().set({
      [backupMetaKey()]: BackupMeta.parse({ lastExportAt: timestamp }),
    });
  });
}

type Unsubscribe = () => void;

function subscribe(
  isRelevant: (changedKeys: string[]) => boolean,
  cb: () => void,
): Unsubscribe {
  const listener = (changes: Record<string, unknown>, areaName: string) => {
    if (areaName === 'local' && isRelevant(Object.keys(changes))) cb();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

/** Calls `cb` when the index or any cycle record changes. */
export function onCyclesChanged(cb: () => void): Unsubscribe {
  return subscribe(
    (keys) => keys.some((k) => k === indexKey() || isCycleKey(k)),
    cb,
  );
}

/** Calls `cb` when this cycle's plan changes. */
export function onPlanChanged(cycleId: string, cb: () => void): Unsubscribe {
  return subscribe((keys) => keys.includes(planKey(cycleId)), cb);
}

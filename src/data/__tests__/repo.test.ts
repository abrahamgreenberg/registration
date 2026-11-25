import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { addAttempt, emptyPlan } from '../../core/plan';
import { Cycle, Plan } from '../../core/schema';
import { cycleKey, indexKey, metaKey, planKey } from '../keys';
import {
  createCycle,
  deleteCycle,
  duplicateCycle,
  getCycle,
  getPlan,
  getPlans,
  listCycles,
  onCyclesChanged,
  onPlanChanged,
  savePlan,
  updateCycle,
} from '../repo';

const input = {
  name: 'Fall 2026',
  kind: 'priority' as const,
  opensAt: '2026-04-01T12:00:00.000Z',
  timeZone: 'America/New_York',
};

const stored = async (key: string) =>
  (await browser.storage.local.get(key))[key];

async function seededSource() {
  const source = await createCycle(input);
  let plan = emptyPlan(source.id);
  plan = addAttempt(plan, {
    crn: '11111',
    code: 'MATH 101',
    groupName: 'Math',
  });
  plan = addAttempt(plan, { crn: '22222', groupName: 'math' });
  plan = addAttempt(plan, { crn: '33333' });
  await savePlan(plan);
  return { source, plan: await getPlan(source.id) };
}

beforeEach(() => {
  fakeBrowser.reset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createCycle', () => {
  it('writes the cycle, a blank plan and the index', async () => {
    const cycle = await createCycle(input);
    expect(Cycle.parse(await stored(cycleKey(cycle.id)))).toEqual(cycle);
    expect(await stored(planKey(cycle.id))).toEqual({
      cycleId: cycle.id,
      groups: [],
      attempts: [],
    });
    expect(await stored(indexKey())).toEqual({ cycleIds: [cycle.id] });
    expect(await stored(metaKey())).toEqual({ schemaVersion: 1 });
    expect(cycle).toMatchObject({
      ...input,
      checklist: {
        coursesAdded: false,
        remindersSet: false,
        dryRunFingerprint: null,
      },
    });
  });

  it('appends to the index in creation order', async () => {
    const a = await createCycle(input);
    const b = await createCycle({ ...input, name: 'Spring' });
    expect(await stored(indexKey())).toEqual({ cycleIds: [a.id, b.id] });
  });

  it('uses exactly one storage set call', async () => {
    await listCycles(); // first run writes meta
    const set = vi.spyOn(browser.storage.local, 'set');
    await createCycle(input);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid name without writing anything', async () => {
    await expect(createCycle({ ...input, name: '' })).rejects.toThrow();
    expect((await listCycles()).cycles).toEqual([]);
    expect(await stored(indexKey())).toBeUndefined();
  });

  it('copies a source plan with new ids, same order and rules', async () => {
    const { source, plan } = await seededSource();
    const copy = await createCycle({
      ...input,
      name: 'Spring',
      copyFromId: source.id,
    });
    const copied = Plan.parse(await stored(planKey(copy.id)));
    expect(copied.cycleId).toBe(copy.id);
    expect(copied.attempts.map((a) => a.crn)).toEqual([
      '11111',
      '22222',
      '33333',
    ]);
    expect(copied.attempts[0]?.code).toBe('MATH 101');
    expect(copied.groups.map((g) => [g.name, g.need])).toEqual([['Math', 1]]);

    const oldIds = new Set([...plan.attempts, ...plan.groups].map((x) => x.id));
    for (const x of [...copied.attempts, ...copied.groups]) {
      expect(oldIds.has(x.id)).toBe(false);
    }
    expect(copied.attempts[0]?.groupId).toBe(copied.groups[0]?.id);
    expect(copied.attempts[2]?.groupId).toBeNull();
    // the source is untouched
    expect(await getPlan(source.id)).toEqual(plan);
  });

  it('rejects copying from a missing cycle', async () => {
    await expect(createCycle({ ...input, copyFromId: 'nope' })).rejects.toThrow(
      /missing/,
    );
  });
});

describe('duplicateCycle', () => {
  it('names it "<name> (copy)" and copies the plan', async () => {
    const { source } = await seededSource();
    const copy = await duplicateCycle(source.id);
    expect(copy.name).toBe('Fall 2026 (copy)');
    expect(copy).toMatchObject({
      kind: source.kind,
      opensAt: source.opensAt,
      checklist: {
        coursesAdded: false,
        remindersSet: false,
        dryRunFingerprint: null,
      },
    });
    expect(copy.id).not.toBe(source.id);
    expect((await getPlan(copy.id)).attempts).toHaveLength(3);
  });

  it('keeps the name within 60 characters', async () => {
    const long = await createCycle({ ...input, name: 'x'.repeat(60) });
    const copy = await duplicateCycle(long.id);
    expect(copy.name).toHaveLength(60);
    expect(copy.name.endsWith(' (copy)')).toBe(true);
  });
});

describe('updateCycle', () => {
  it('applies the patch and bumps updatedAt', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const cycle = await createCycle(input);
    vi.setSystemTime(5_000);
    const next = await updateCycle(cycle.id, {
      name: 'Renamed',
      checklist: { remindersSet: true },
    });
    expect(next).toMatchObject({
      name: 'Renamed',
      checklist: {
        coursesAdded: false,
        remindersSet: true,
        dryRunFingerprint: null,
      },
      createdAt: 1_000,
      updatedAt: 5_000,
    });
    expect(await getCycle(cycle.id)).toEqual(next);
  });

  it('rejects an invalid patch and a missing cycle', async () => {
    const cycle = await createCycle(input);
    await expect(updateCycle(cycle.id, { name: '' })).rejects.toThrow();
    expect((await getCycle(cycle.id))?.name).toBe('Fall 2026');
    await expect(updateCycle('nope', { name: 'x' })).rejects.toThrow(
      /not found/,
    );
  });
});

describe('deleteCycle', () => {
  it('removes the cycle and plan keys and the index entry', async () => {
    const keep = await createCycle(input);
    const { source } = await seededSource();
    await deleteCycle(source.id);
    expect(await stored(cycleKey(source.id))).toBeUndefined();
    expect(await stored(planKey(source.id))).toBeUndefined();
    expect(await stored(indexKey())).toEqual({ cycleIds: [keep.id] });
    expect((await listCycles()).cycles.map((c) => c.id)).toEqual([keep.id]);
  });
});

describe('savePlan / getPlan', () => {
  it('returns an empty plan when none is stored', async () => {
    expect(await getPlan('missing')).toEqual(emptyPlan('missing'));
  });

  it('writes the plan and bumps updatedAt in one set call', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const cycle = await createCycle(input);
    vi.setSystemTime(9_000);
    const set = vi.spyOn(browser.storage.local, 'set');
    await savePlan(addAttempt(emptyPlan(cycle.id), { crn: '12345' }));
    expect(set).toHaveBeenCalledTimes(1);
    expect((await getCycle(cycle.id))?.updatedAt).toBe(9_000);
    expect((await getPlan(cycle.id)).attempts).toHaveLength(1);
  });

  it('refuses to save an invalid plan or one for a missing cycle', async () => {
    const cycle = await createCycle(input);
    await expect(
      savePlan(addAttempt(emptyPlan(cycle.id), { crn: '12' })),
    ).rejects.toThrow();
    expect((await getPlan(cycle.id)).attempts).toEqual([]);
    await expect(savePlan(emptyPlan('nope'))).rejects.toThrow(/not found/);
  });

  it('throws on a corrupt plan and leaves it in place', async () => {
    const cycle = await createCycle(input);
    await browser.storage.local.set({ [planKey(cycle.id)]: { junk: true } });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(getPlan(cycle.id)).rejects.toThrow(/unreadable/);
    expect(await stored(planKey(cycle.id))).toEqual({ junk: true });
  });
});

describe('unreadable records', () => {
  it('skips a corrupt cycle, reports its key, warns, and does not delete it', async () => {
    const good = await createCycle(input);
    const corrupt = { id: 'bad', name: '', kind: 'nope' };
    await browser.storage.local.set({
      [cycleKey('bad')]: corrupt,
      [indexKey()]: { cycleIds: [good.id, 'bad', 'ghost'] },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { cycles, unreadable } = await listCycles();
    expect(cycles.map((c) => c.id)).toEqual([good.id]);
    expect(unreadable).toEqual([cycleKey('bad'), cycleKey('ghost')]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(await stored(cycleKey('bad'))).toEqual(corrupt);
    expect(await stored(indexKey())).toEqual({
      cycleIds: [good.id, 'bad', 'ghost'],
    });
  });

  it('reports an unreadable index and refuses to overwrite it', async () => {
    await listCycles();
    await browser.storage.local.set({ [indexKey()]: 'garbage' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await listCycles()).toEqual({
      cycles: [],
      unreadable: [indexKey()],
    });
    await expect(createCycle(input)).rejects.toThrow(/unreadable/);
    expect(await stored(indexKey())).toBe('garbage');
  });

  it('getCycle returns null for a corrupt record', async () => {
    await listCycles();
    await browser.storage.local.set({ [cycleKey('bad')]: 42 });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await getCycle('bad')).toBeNull();
    expect(await stored(cycleKey('bad'))).toBe(42);
  });
});

describe('change notifications', () => {
  it('fires storage.onChanged on a write', async () => {
    const listener = vi.fn();
    browser.storage.onChanged.addListener(listener);
    const cycle = await createCycle(input);
    expect(listener).toHaveBeenCalled();
    const [changes, areaName] = listener.mock.calls.at(-1) ?? [];
    expect(areaName).toBe('local');
    expect(Object.keys(changes)).toEqual(
      expect.arrayContaining([
        cycleKey(cycle.id),
        planKey(cycle.id),
        indexKey(),
      ]),
    );
  });

  it('onCyclesChanged fires for cycle writes and stops after unsubscribe', async () => {
    const cb = vi.fn();
    const unsubscribe = onCyclesChanged(cb);
    const cycle = await createCycle(input);
    expect(cb).toHaveBeenCalled();
    cb.mockClear();
    unsubscribe();
    await updateCycle(cycle.id, { name: 'x' });
    expect(cb).not.toHaveBeenCalled();
  });

  it('onPlanChanged fires only for its own plan', async () => {
    const a = await createCycle(input);
    const b = await createCycle(input);
    const cb = vi.fn();
    const unsubscribe = onPlanChanged(a.id, cb);
    await savePlan(addAttempt(emptyPlan(b.id), { crn: '12345' }));
    expect(cb).not.toHaveBeenCalled();
    await savePlan(addAttempt(emptyPlan(a.id), { crn: '12345' }));
    expect(cb).toHaveBeenCalled();
    unsubscribe();
  });
});

describe('getPlans', () => {
  it('returns plans by cycle id, empty for missing, in one read', async () => {
    const { source } = await seededSource();
    const other = await createCycle(input);
    const get = vi.spyOn(browser.storage.local, 'get');
    const plans = await getPlans([source.id, other.id, 'ghost']);
    expect(get).toHaveBeenCalledTimes(2); // schema check + one batched read
    expect(plans[source.id]?.attempts).toHaveLength(3);
    expect(plans[other.id]).toEqual(emptyPlan(other.id));
    expect(plans.ghost).toEqual(emptyPlan('ghost'));
    expect(await getPlans([])).toEqual({});
  });

  it('shows a corrupt plan as empty without touching it', async () => {
    const cycle = await createCycle(input);
    await browser.storage.local.set({ [planKey(cycle.id)]: { junk: true } });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await getPlans([cycle.id]))[cycle.id]).toEqual(emptyPlan(cycle.id));
    expect(await stored(planKey(cycle.id))).toEqual({ junk: true });
  });
});

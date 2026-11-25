import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../core/__tests__/helpers';
import { setAlsoRetire } from '../../core/plan';
import { samplePlan } from '../../core/sample';
import { createCycle, duplicateCycle, getPlan, savePlan } from '../repo';

const input = {
  name: 'Spring',
  kind: 'priority' as const,
  opensAt: '2027-01-10T12:00:00.000Z',
  timeZone: 'America/New_York',
};

beforeEach(() => fakeBrowser.reset());

describe('phase 2 and storage', () => {
  it('B6: a duplicate keeps its own links after the original is emptied', async () => {
    const source = await createCycle(input);
    let plan = mkPlan(
      [
        { id: 'A', crn: '11111', groupId: 'g' },
        { id: 'B', crn: '22222', groupId: 'g' },
        { id: 'D', crn: '44444' },
      ],
      [{ id: 'g', name: 'Gen Ed' }],
    );
    plan = setAlsoRetire({ ...plan, cycleId: source.id }, 'A', ['D']);
    await savePlan(plan);

    const copy = await duplicateCycle(source.id);
    await savePlan({ cycleId: source.id, groups: [], attempts: [] });

    const copied = await getPlan(copy.id);
    const [a, , d] = copied.attempts;
    expect(copied.attempts).toHaveLength(3);
    expect(a?.onRegistered.alsoRetire).toEqual([d?.id]);
    expect(d?.id).not.toBe('D');
    expect((await getPlan(source.id)).attempts).toEqual([]);
  });

  it('B16: rules, groups, needs and sample data add no new storage keys', async () => {
    const cycle = await createCycle(input);
    await savePlan(samplePlan(cycle.id));
    await duplicateCycle(cycle.id);

    const keys = Object.keys(await browser.storage.local.get(null));
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(key).toMatch(/^(meta|index|cycle:.+|plan:.+)$/);
    }
    expect(keys.filter((k) => k.startsWith('plan:'))).toHaveLength(2);
    expect(keys.filter((k) => k.startsWith('cycle:'))).toHaveLength(2);
  });

  it('keeps the rule fields through a save and a read', async () => {
    const cycle = await createCycle(input);
    const plan = samplePlan(cycle.id);
    await savePlan(plan);
    expect(await getPlan(cycle.id)).toEqual(plan);
  });
});

describe('runs and copies', () => {
  it('duplicateCycle and createCycle with copyFromId never copy when it last ran', async () => {
    const { createRun } = await import('../../core/run');
    const { startRun } = await import('../runRepo.write');
    const { getLastRan } = await import('../runRepo.read');
    const source = await createCycle(input);
    const plan = { ...samplePlan(source.id) };
    await savePlan(plan);
    await startRun(createRun(plan, source.id, 1000));

    await duplicateCycle(source.id);
    await createCycle({ ...input, name: 'From form', copyFromId: source.id });

    expect(await getLastRan()).toEqual({ [source.id]: 1000 });
  });

  it('keeps when a cycle last ran out of a backup', async () => {
    const { createRun } = await import('../../core/run');
    const { startRun } = await import('../runRepo.write');
    const { buildBackup, serializeBackup } = await import('../../core/backup');
    const { readAllForBackup } = await import('../repo');
    const cycle = await createCycle(input);
    const plan = { ...samplePlan(cycle.id) };
    await savePlan(plan);
    await startRun(createRun(plan, cycle.id, 1234567));

    const { entries } = await readAllForBackup();
    expect(entries).toHaveLength(1);
    const text = serializeBackup(buildBackup(entries, new Date(0)));
    expect(text).not.toContain('lastRan');
    expect(text).not.toContain('1234567');
  });
});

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
  it('duplicateCycle and createCycle with copyFromId never copy a run', async () => {
    const { createRun } = await import('../../core/run');
    const { saveRun } = await import('../runRepo.write');
    const { runKey, activeRunKey } = await import('../keys');
    const source = await createCycle(input);
    const plan = { ...samplePlan(source.id) };
    await savePlan(plan);
    await saveRun(createRun(plan, source.id, 1000), { active: source.id });

    const dup = await duplicateCycle(source.id);
    const viaForm = await createCycle({
      ...input,
      name: 'From form',
      copyFromId: source.id,
    });

    const keys = Object.keys(await browser.storage.local.get(null));
    expect(keys.filter((k) => k.startsWith('run:'))).toEqual([
      runKey(source.id),
    ]);
    expect(keys).not.toContain(runKey(dup.id));
    expect(keys).not.toContain(runKey(viaForm.id));
    expect(keys.filter((k) => k === activeRunKey())).toHaveLength(1);
    const active = (await browser.storage.local.get(activeRunKey()))[
      activeRunKey()
    ];
    expect(active).toEqual({ cycleId: source.id });
  });
});

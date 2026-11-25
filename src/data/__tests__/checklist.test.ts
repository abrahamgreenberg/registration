import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createCycle, getCycle, updateCycle } from '../repo';

const input = {
  name: 'Fall',
  kind: 'priority' as const,
  opensAt: '2027-01-10T12:00:00.000Z',
  timeZone: 'UTC',
};

beforeEach(() => {
  fakeBrowser.reset();
});

describe('the checklist on a cycle', () => {
  it('starts with nothing ticked', async () => {
    const cycle = await createCycle(input);
    expect(cycle.checklist).toEqual({
      coursesAdded: false,
      remindersSet: false,
      dryRunFingerprint: null,
    });
  });

  it('changes one tick without touching the others', async () => {
    const cycle = await createCycle(input);
    await updateCycle(cycle.id, { checklist: { coursesAdded: true } });
    await updateCycle(cycle.id, { checklist: { remindersSet: true } });
    expect((await getCycle(cycle.id))?.checklist).toEqual({
      coursesAdded: true,
      remindersSet: true,
      dryRunFingerprint: null,
    });
  });

  it('remembers only a fingerprint when a dry run is done', async () => {
    const cycle = await createCycle(input);
    const next = await updateCycle(cycle.id, {
      checklist: { dryRunFingerprint: 'abc12345' },
    });
    expect(next.checklist.dryRunFingerprint).toBe('abc12345');
    expect(Object.keys(await browser.storage.local.get(null)).sort()).toEqual(
      [`cycle:${cycle.id}`, 'index', `plan:${cycle.id}`, 'meta'].sort(),
    );
  });
});

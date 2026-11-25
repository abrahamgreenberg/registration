import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../core/__tests__/helpers';
import { createRun } from '../../core/run';
import type { Run } from '../../core/runSchema';
import { lastRanKey } from '../keys';
import { getCurrentRun, getLastRan } from '../runRepo.read';
import { deleteRun, saveRun, startRun } from '../runRepo.write';

const make = (cycleId: string, startedAt: number): Run =>
  createRun(
    { ...mkPlan([{ id: `${cycleId}-a` }]), cycleId },
    cycleId,
    startedAt,
  );

beforeEach(() => fakeBrowser.reset());

describe('the one run', () => {
  it('startRun stores the run and stamps its cycle in one go', async () => {
    await startRun(make('a', 100));
    expect(await getLastRan()).toEqual({ a: 100 });
    expect(await getCurrentRun()).toMatchObject({
      kind: 'ok',
      run: { cycleId: 'a' },
    });
  });

  it('a second start replaces the run but keeps every stamp', async () => {
    await startRun(make('a', 100));
    await startRun(make('b', 200));
    expect(await getLastRan()).toEqual({ a: 100, b: 200 });
    const read = await getCurrentRun();
    expect(read.kind === 'ok' && read.run.cycleId).toBe('b');
  });

  it('saving progress never touches the stamps, and deleting keeps them', async () => {
    await startRun(make('a', 100));
    await saveRun({ ...make('a', 100), autoCopy: false });
    expect(await getLastRan()).toEqual({ a: 100 });
    await deleteRun();
    expect((await getCurrentRun()).kind).toBe('none');
    expect(await getLastRan()).toEqual({ a: 100 });
  });

  it('ignores an unreadable stamp record instead of failing', async () => {
    await browser.storage.local.set({ [lastRanKey()]: 'nope' });
    expect(await getLastRan()).toEqual({});
  });
});

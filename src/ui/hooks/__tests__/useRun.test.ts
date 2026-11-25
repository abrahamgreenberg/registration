import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../../core/__tests__/helpers';
import { createRun } from '../../../core/run';
import { currentRunKey } from '../../../data/keys';
import { saveDryRun, saveRun } from '../../../data/runRepo.write';
import { loadRunSnapshot, touchesRun } from '../useRun';

const run = () =>
  createRun({ ...mkPlan([{ id: 'a' }]), cycleId: 'c1' }, 'c1', 1);

beforeEach(() => fakeBrowser.reset());

describe('loadRunSnapshot', () => {
  it('is none with no run', async () => {
    expect(await loadRunSnapshot()).toEqual({ kind: 'none' });
  });

  it('loads the run', async () => {
    await saveRun(run());
    expect(await loadRunSnapshot()).toEqual({
      kind: 'ok',
      run: run(),
      dry: false,
    });
  });

  it('shows the dry run instead of the real run while there is one', async () => {
    await saveRun(run());
    const practice = createRun(
      { ...mkPlan([{ id: 'p' }]), cycleId: 'c2' },
      'c2',
      Date.now(),
    );
    await saveDryRun(practice);
    expect(await loadRunSnapshot()).toEqual({
      kind: 'ok',
      run: practice,
      dry: true,
    });
  });

  it('ignores a dry run that has gone stale', async () => {
    await saveRun(run());
    await saveDryRun(
      createRun({ ...mkPlan([{ id: 'p' }]), cycleId: 'c2' }, 'c2', 1),
    );
    expect(await loadRunSnapshot()).toMatchObject({ kind: 'ok', dry: false });
  });

  it('reports an unreadable run and leaves it alone', async () => {
    const garbage = { cycleId: 'c1', events: 7 };
    await browser.storage.local.set({ [currentRunKey()]: garbage });
    const snapshot = await loadRunSnapshot();
    expect(snapshot.kind).toBe('unreadable');
    expect(
      (await browser.storage.local.get(currentRunKey()))[currentRunKey()],
    ).toEqual(garbage);
  });
});

describe('touchesRun', () => {
  it('notices the run and last-ran records, and nothing else', () => {
    expect(touchesRun({ currentRun: {} })).toBe(true);
    expect(touchesRun({ lastRan: {} })).toBe(true);
    expect(touchesRun({ 'plan:abc': {}, 'cycle:abc': {} })).toBe(false);
  });
});

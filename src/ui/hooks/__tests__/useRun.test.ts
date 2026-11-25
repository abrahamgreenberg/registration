import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../../core/__tests__/helpers';
import { createRun } from '../../../core/run';
import { activeRunKey, runKey } from '../../../data/keys';
import { saveDryRun, saveRun } from '../../../data/runRepo.write';
import { loadRunSnapshot, touchesRun } from '../useRun';

const run = () =>
  createRun({ ...mkPlan([{ id: 'a' }]), cycleId: 'c1' }, 'c1', 1);

beforeEach(() => fakeBrowser.reset());

describe('loadRunSnapshot', () => {
  it('is none with no active run', async () => {
    expect(await loadRunSnapshot()).toEqual({ kind: 'none' });
  });

  it('loads the active run', async () => {
    await saveRun(run(), { active: 'c1' });
    expect(await loadRunSnapshot()).toEqual({
      kind: 'ok',
      run: run(),
      dry: false,
    });
  });

  it('shows the dry run instead of the active run while there is one', async () => {
    await saveRun(run(), { active: 'c1' });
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
    await saveRun(run(), { active: 'c1' });
    await saveDryRun(
      createRun({ ...mkPlan([{ id: 'p' }]), cycleId: 'c2' }, 'c2', 1),
    );
    expect(await loadRunSnapshot()).toMatchObject({ kind: 'ok', dry: false });
  });

  it('is none when the active run record is missing', async () => {
    await browser.storage.local.set({ [activeRunKey()]: { cycleId: 'gone' } });
    expect(await loadRunSnapshot()).toEqual({ kind: 'none' });
  });

  it('reports an unreadable run and leaves it alone', async () => {
    const garbage = { cycleId: 'c1', events: 7 };
    await browser.storage.local.set({
      [activeRunKey()]: { cycleId: 'c1' },
      [runKey('c1')]: garbage,
    });
    const snapshot = await loadRunSnapshot();
    expect(snapshot.kind).toBe('unreadable');
    expect(
      (await browser.storage.local.get(runKey('c1')))[runKey('c1')],
    ).toEqual(garbage);
  });

  it('reports an unreadable active-run record', async () => {
    await browser.storage.local.set({ [activeRunKey()]: { cycleId: 5 } });
    expect((await loadRunSnapshot()).kind).toBe('unreadable');
  });
});

describe('touchesRun', () => {
  it('notices the active-run and run records, and nothing else', () => {
    expect(touchesRun({ activeRun: {} })).toBe(true);
    expect(touchesRun({ 'run:abc': {} })).toBe(true);
    expect(touchesRun({ 'plan:abc': {}, 'cycle:abc': {} })).toBe(false);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../../core/__tests__/helpers';
import { applyOutcome, createRun } from '../../../core/run';
import type { Run } from '../../../core/runSchema';
import { currentRunKey } from '../../../data/keys';
import { saveRun, startRun } from '../../../data/runRepo.write';
import { loadRunStatus, runInfoFor } from '../useRunStatus';

const make = (cycleId: string, size = 2): Run =>
  createRun(
    {
      ...mkPlan(
        Array.from({ length: size }, (_, i) => ({ id: `${cycleId}${i}` })),
      ),
      cycleId,
    },
    cycleId,
    1000,
  );

beforeEach(() => fakeBrowser.reset());

describe('runInfoFor', () => {
  it('is running until the run finishes or is ended', () => {
    const run = make('c');
    expect(runInfoFor(run)).toEqual({
      cycleId: 'c',
      status: 'running',
      startedAt: 1000,
    });
    const one = applyOutcome(run, { outcome: 'X' }, 5000).run;
    expect(runInfoFor(one).status).toBe('running');
    const done = applyOutcome(one, { outcome: 'X' }, 6000).run;
    expect(runInfoFor(done).status).toBe('finished');
    expect(runInfoFor({ ...one, endedAt: 7000 }).status).toBe('finished');
  });
});

describe('loadRunStatus', () => {
  it('is empty with nothing stored', async () => {
    expect(await loadRunStatus()).toEqual({
      run: null,
      unreadable: false,
      lastRan: {},
    });
  });

  it('reports the one run and when each cycle last ran', async () => {
    await startRun(make('a'));
    await startRun({ ...make('b'), startedAt: 2000 });
    expect(await loadRunStatus()).toEqual({
      run: { cycleId: 'b', status: 'running', startedAt: 2000 },
      unreadable: false,
      lastRan: { a: 1000, b: 2000 },
    });
  });

  it('keeps reporting a finished run until it is cleared', async () => {
    const done = applyOutcome(
      applyOutcome(make('a'), { outcome: 'X' }, 5000).run,
      { outcome: 'X' },
      6000,
    ).run;
    await saveRun(done);
    expect((await loadRunStatus()).run?.status).toBe('finished');
  });

  it('flags an unreadable run without touching it', async () => {
    const garbage = { cycleId: 'x', events: 3 };
    await browser.storage.local.set({ [currentRunKey()]: garbage });
    const status = await loadRunStatus();
    expect(status).toMatchObject({ run: null, unreadable: true });
    expect(
      (await browser.storage.local.get(currentRunKey()))[currentRunKey()],
    ).toEqual(garbage);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../../core/__tests__/helpers';
import { applyOutcome, createRun } from '../../../core/run';
import type { Run } from '../../../core/runSchema';
import { runKey } from '../../../data/keys';
import { saveRun } from '../../../data/runRepo.write';
import { loadRuns, runInfoFor } from '../useRuns';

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
      status: 'running',
      startedAt: 1000,
      endedAt: null,
      unreadable: false,
    });
    const one = applyOutcome(run, { outcome: 'X' }, 5000).run;
    expect(runInfoFor(one).status).toBe('running');
    const done = applyOutcome(one, { outcome: 'X' }, 6000).run;
    expect(runInfoFor(done)).toMatchObject({
      status: 'finished',
      endedAt: 6000,
    });
    expect(runInfoFor({ ...one, endedAt: 7000 })).toMatchObject({
      status: 'ended',
      endedAt: 7000,
    });
  });
});

describe('loadRuns', () => {
  it('is empty with nothing stored', async () => {
    expect(await loadRuns()).toEqual({ runs: {}, activeCycleId: null });
  });

  it('maps every cycle to its run and reports the active one', async () => {
    const a = applyOutcome(
      applyOutcome(make('a'), { outcome: 'X' }, 5000).run,
      { outcome: 'X' },
      6000,
    ).run;
    await saveRun(a);
    await saveRun(make('b'), { active: 'b' });
    const snap = await loadRuns();
    expect(snap.activeCycleId).toBe('b');
    expect(snap.runs.a?.status).toBe('finished');
    expect(snap.runs.b?.status).toBe('running');
  });

  it('lists an unreadable run without touching it', async () => {
    const garbage = { cycleId: 'x', events: 3 };
    await browser.storage.local.set({ [runKey('x')]: garbage });
    await saveRun(make('good'));
    const snap = await loadRuns();
    expect(snap.runs.x).toEqual({
      status: 'ended',
      startedAt: 0,
      endedAt: null,
      unreadable: true,
    });
    expect(snap.runs.good?.unreadable).toBe(false);
    expect((await browser.storage.local.get(runKey('x')))[runKey('x')]).toEqual(
      garbage,
    );
  });
});

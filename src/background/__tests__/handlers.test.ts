import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../core/__tests__/helpers';
import { badgeFor } from '../../core/badge';
import { replay } from '../../core/engine';
import { planFingerprint } from '../../core/readiness';
import { Run } from '../../core/runSchema';
import type { Plan } from '../../core/schema';
import { activeRunKey, runKey } from '../../data/keys';
import {
  createCycle,
  deleteCycle,
  getCycle,
  savePlan,
  updateCycle,
} from '../../data/repo';
import { getActiveRun, getDryRun, getRun } from '../../data/runRepo.read';
import { createHandlers } from '../handlers';

const clock = { t: 1_000_000 };
const copies: string[] = [];
const badges: ReturnType<typeof badgeFor>[] = [];
const fx = { copyOk: true };

const handlers = () =>
  createHandlers({
    now: () => clock.t,
    effects: {
      copy: async (text) => {
        copies.push(text);
        return fx.copyOk;
      },
      setBadge: async (run, dry) => {
        badges.push(badgeFor(run, dry));
      },
    },
  });

const input = {
  name: 'Fall',
  kind: 'priority' as const,
  opensAt: '2027-01-10T12:00:00.000Z',
  timeZone: 'America/New_York',
};

/**
 * A cycle whose plan has `n` solo attempts a0..a(n-1), CRNs 10001.., with its
 * checklist done (a run can only be started on a ready cycle).
 */
async function cycleWith(n: number, name = 'Fall', ready = true) {
  const cycle = await createCycle({ ...input, name });
  const plan: Plan = {
    ...mkPlan(Array.from({ length: n }, (_, i) => ({ id: `${name}-a${i}` }))),
    cycleId: cycle.id,
  };
  if (n > 0) await savePlan(plan);
  if (n > 0 && ready) {
    await updateCycle(cycle.id, {
      checklist: {
        coursesAdded: true,
        remindersSet: true,
        dryRunFingerprint: planFingerprint(plan),
      },
    });
  }
  return { cycle, plan };
}

const stored = async (cycleId: string) => {
  const read = await getRun(cycleId);
  if (read.kind !== 'ok') throw new Error(`no run stored (${read.kind})`);
  return read.run;
};

/** Moves the clock past the 600 ms duplicate window. */
const tick = (ms = 1000) => {
  clock.t += ms;
};

beforeEach(() => {
  fakeBrowser.reset();
  clock.t = 1_000_000;
  copies.length = 0;
  badges.length = 0;
  fx.copyOk = true;
});

describe('startRun', () => {
  it('snapshots the plan, makes the run active and shows rank 1', async () => {
    const { cycle, plan } = await cycleWith(3);
    const res = await handlers().startRun({ cycleId: cycle.id });
    expect(res).toMatchObject({ ok: true, code: 'started' });
    expect(res.run?.nextUp?.rank).toBe(1);
    const run = await stored(cycle.id);
    expect(run.plan).toEqual(plan);
    expect(run.startedAt).toBe(clock.t);
    expect(await getActiveRun()).toEqual({
      cycleId: cycle.id,
      unreadable: false,
    });
    expect(badges.at(-1)).toMatchObject({ text: '1', color: 'running' });
    expect(copies).toEqual([]);
  });

  it('later edits to the cycle never change the run', async () => {
    const { cycle, plan } = await cycleWith(3);
    await handlers().startRun({ cycleId: cycle.id });
    await savePlan({ ...plan, attempts: plan.attempts.slice(0, 1) });
    expect((await stored(cycle.id)).plan.attempts).toHaveLength(3);
  });

  it('resumes an unfinished run unchanged', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    const before = await stored(cycle.id);
    clock.t += 50_000;
    const res = await h.startRun({ cycleId: cycle.id });
    expect(res).toMatchObject({ ok: true, code: 'resumed' });
    expect(await stored(cycle.id)).toEqual(before);
  });

  it('errors on an empty plan and a missing cycle', async () => {
    const { cycle } = await cycleWith(0);
    const h = handlers();
    expect(await h.startRun({ cycleId: cycle.id })).toMatchObject({
      ok: false,
      code: 'empty_plan',
    });
    expect((await getRun(cycle.id)).kind).toBe('none');
    expect(await h.startRun({ cycleId: 'nope' })).toMatchObject({
      ok: false,
      code: 'cycle_not_found',
    });
  });

  it('refuses a cycle that is not ready, and stores nothing', async () => {
    const { cycle } = await cycleWith(2, 'Fall', false);
    const res = await handlers().startRun({ cycleId: cycle.id });
    expect(res).toMatchObject({ ok: false, code: 'not_ready' });
    expect((await getRun(cycle.id)).kind).toBe('none');
    expect((await getActiveRun()).cycleId).toBeNull();
  });

  it('refuses again when the plan changed after the dry run', async () => {
    const { cycle, plan } = await cycleWith(2);
    await savePlan({ ...plan, attempts: plan.attempts.slice(0, 1) });
    expect(await handlers().startRun({ cycleId: cycle.id })).toMatchObject({
      ok: false,
      code: 'not_ready',
    });
  });

  it('lets two cycles each have their own run at once', async () => {
    const one = await cycleWith(2, 'First');
    const two = await cycleWith(2, 'Second');
    const h = handlers();
    expect((await h.startRun({ cycleId: one.cycle.id })).code).toBe('started');
    tick();
    await h.applyOutcome({ outcome: 'R' });
    expect((await h.startRun({ cycleId: two.cycle.id })).code).toBe('started');
    expect((await getActiveRun()).cycleId).toBe(two.cycle.id);
    // The first run is untouched and can be resumed.
    expect((await stored(one.cycle.id)).events).toHaveLength(1);
    expect((await stored(one.cycle.id)).endedAt).toBeNull();
    const back = await h.startRun({ cycleId: one.cycle.id });
    expect(back).toMatchObject({ ok: true, code: 'resumed' });
    expect((await getActiveRun()).cycleId).toBe(one.cycle.id);
    expect((await stored(two.cycle.id)).events).toEqual([]);
  });

  it('resumes a run in progress even if the cycle is no longer ready', async () => {
    const { cycle, plan } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    await savePlan({ ...plan, attempts: plan.attempts.slice(0, 1) });
    expect((await h.startRun({ cycleId: cycle.id })).code).toBe('resumed');
  });

  it('replaces a run in progress only when restart is true', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    expect((await h.startRun({ cycleId: cycle.id })).code).toBe('resumed');
    expect((await stored(cycle.id)).events).toHaveLength(1);
    clock.t += 100_000;
    const fresh = await h.startRun({ cycleId: cycle.id, restart: true });
    expect(fresh.code).toBe('started');
    expect((await stored(cycle.id)).events).toEqual([]);
  });

  it('keeps the old run when a restart is refused', async () => {
    const { cycle, plan } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    await savePlan({ ...plan, attempts: plan.attempts.slice(0, 1) });
    const res = await h.startRun({ cycleId: cycle.id, restart: true });
    expect(res).toMatchObject({ ok: false, code: 'not_ready' });
    expect((await stored(cycle.id)).events).toHaveLength(1);
  });

  it('returns an ended run unchanged unless restart is true', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    await h.endRun();
    const ended = await stored(cycle.id);
    const same = await h.startRun({ cycleId: cycle.id });
    expect(same).toMatchObject({ ok: true, code: 'already_ended' });
    expect(await stored(cycle.id)).toEqual(ended);

    clock.t += 100_000;
    const again = await h.startRun({ cycleId: cycle.id, restart: true });
    expect(again.code).toBe('started');
    const fresh = await stored(cycle.id);
    expect(fresh.events).toEqual([]);
    expect(fresh.endedAt).toBeNull();
    expect(fresh.startedAt).toBe(clock.t);
  });
});

describe('applyOutcome', () => {
  it('serializes ten concurrent calls and stores what replay expects', async () => {
    const { cycle } = await cycleWith(12);
    let t = 1_000_000;
    const h = createHandlers({
      now: () => (t += 1000),
      effects: { copy: async () => true, setBadge: async () => {} },
    });
    await h.startRun({ cycleId: cycle.id });
    const outcomes = [
      'R',
      'W',
      'F',
      'X',
      'R',
      'X',
      'W',
      'F',
      'R',
      'X',
    ] as const;
    const results = await Promise.all(
      outcomes.map((outcome) => h.applyOutcome({ outcome })),
    );
    expect(results.every((r) => r.ok && r.code === 'applied')).toBe(true);

    const run = await stored(cycle.id);
    expect(run.events.map((e) => e.outcome)).toEqual([...outcomes]);
    expect(run.events.map((e) => e.attemptId)).toEqual(
      outcomes.map((_, i) => `Fall-a${i}`),
    );
    expect(replay(run.plan, run.events).rejected).toEqual([]);
    expect(Run.safeParse(run).success).toBe(true);
  });

  it('rejects a stale expectedAttemptId without writing', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    const res = await h.applyOutcome({
      outcome: 'R',
      expectedAttemptId: 'Fall-a1',
    });
    expect(res).toMatchObject({ ok: false, code: 'stale' });
    expect(res.message).toBe('The next course changed. Check the panel.');
    expect((await stored(cycle.id)).events).toEqual([]);
    const ok = await h.applyOutcome({
      outcome: 'R',
      expectedAttemptId: 'Fall-a0',
    });
    expect(ok.code).toBe('applied');
  });

  it('ignores a repeated press inside 600 ms', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'W' });
    tick(100);
    const second = await h.applyOutcome({ outcome: 'W' });
    expect(second).toMatchObject({ ok: false, code: 'ignored_duplicate' });
    expect((await stored(cycle.id)).events).toHaveLength(1);
    tick(600);
    expect((await h.applyOutcome({ outcome: 'W' })).code).toBe('applied');
  });

  it('reports no active run, and a finished run', async () => {
    const h = handlers();
    expect(await h.applyOutcome({ outcome: 'R' })).toMatchObject({
      ok: false,
      code: 'no_active_run',
    });
    const { cycle } = await cycleWith(1);
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    tick();
    expect(await h.applyOutcome({ outcome: 'R' })).toMatchObject({
      ok: false,
      code: 'finished',
    });
  });

  it('leaves the stored run unchanged when a write fails', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    const before = await stored(cycle.id);
    tick();
    const spy = vi
      .spyOn(browser.storage.local, 'set')
      .mockRejectedValueOnce(new Error('disk full'));
    const res = await h.applyOutcome({ outcome: 'R' });
    spy.mockRestore();
    expect(res).toMatchObject({ ok: false, code: 'error' });
    expect(res.message).toContain('disk full');
    expect(await stored(cycle.id)).toEqual(before);
    tick();
    expect((await h.applyOutcome({ outcome: 'R' })).code).toBe('applied');
  });
});

describe('a corrupted run', () => {
  it('is reported and never deleted', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    const garbage = { cycleId: cycle.id, events: 'nope' };
    await browser.storage.local.set({
      [runKey(cycle.id)]: garbage,
      [activeRunKey()]: { cycleId: cycle.id },
    });
    expect(await h.startRun({ cycleId: cycle.id })).toMatchObject({
      ok: false,
      code: 'run_unreadable',
    });
    expect(await h.applyOutcome({ outcome: 'R' })).toMatchObject({
      ok: false,
      code: 'run_unreadable',
    });
    expect(await h.undo()).toMatchObject({ code: 'run_unreadable' });
    expect(await h.discardRun({ cycleId: cycle.id })).toMatchObject({
      ok: false,
      code: 'run_unreadable',
    });
    const raw = await browser.storage.local.get(runKey(cycle.id));
    expect(raw[runKey(cycle.id)]).toEqual(garbage);
    expect(badges.at(-1)).toMatchObject({ text: '', color: 'idle' });
  });
});

describe('autoCopy', () => {
  it('copies the next CRN (digits only) after R but not after the last outcome', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    const first = await h.applyOutcome({ outcome: 'R' });
    expect(first.copied).toBe(true);
    expect(copies).toEqual(['10002']);
    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect(copies).toEqual(['10002', '10003']);
    tick();
    const last = await h.applyOutcome({ outcome: 'R' });
    expect(last.copied).toBeUndefined();
    expect(copies).toEqual(['10002', '10003']);
  });

  it('never copies when off, and says so when copying fails', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    expect((await h.setAutoCopy({ value: false })).code).toBe('setting_saved');
    expect((await stored(cycle.id)).autoCopy).toBe(false);
    tick();
    await h.applyOutcome({ outcome: 'R' });
    tick();
    await h.undo();
    expect(copies).toEqual([]);

    await h.setAutoCopy({ value: true });
    fx.copyOk = false;
    tick();
    const res = await h.applyOutcome({ outcome: 'R' });
    expect(res).toMatchObject({ ok: true, code: 'applied', copied: false });
    expect(res.message).toContain('could not be copied');
    expect((await stored(cycle.id)).events).toHaveLength(1);
  });
});

describe('undo', () => {
  it('reopens a finished run and copies the course that is next again', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'X' });
    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect((await stored(cycle.id)).endedAt).not.toBeNull();
    expect(badges.at(-1)).toMatchObject({ text: '✓', color: 'done' });

    copies.length = 0;
    const res = await h.undo();
    expect(res).toMatchObject({ ok: true, code: 'undone' });
    const run = await stored(cycle.id);
    expect(run.endedAt).toBeNull();
    expect(run.events).toHaveLength(1);
    expect(copies).toEqual(['10002']);
    expect(badges.at(-1)).toMatchObject({ text: '2', color: 'running' });
    tick(0);
    expect((await h.applyOutcome({ outcome: 'X' })).code).toBe('applied');
  });

  it('says there is nothing to undo at the start', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    expect(await h.undo()).toMatchObject({
      ok: false,
      code: 'nothing_to_undo',
    });
  });
});

describe('copyNext, endRun, discardRun and the badge', () => {
  it('copies on request, and has nothing to copy when finished', async () => {
    const { cycle } = await cycleWith(1);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    expect(await h.copyNext()).toMatchObject({
      ok: true,
      code: 'copied',
      copied: true,
    });
    expect(copies).toEqual(['10001']);
    tick();
    await h.applyOutcome({ outcome: 'R' });
    expect(await h.copyNext()).toMatchObject({
      ok: false,
      code: 'nothing_to_copy',
    });
    expect(copies).toEqual(['10001']);
  });

  it('reports a failed copy instead of swallowing it', async () => {
    const { cycle } = await cycleWith(1);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    fx.copyOk = false;
    expect(await h.copyNext()).toMatchObject({ ok: false, copied: false });
  });

  it('endRun keeps the record and clears the badge', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    const res = await h.endRun();
    expect(res).toMatchObject({ ok: true, code: 'ended' });
    expect((await stored(cycle.id)).endedAt).toBe(clock.t);
    expect(badges.at(-1)).toMatchObject({ text: '', color: 'idle' });
  });

  it('discardRun deletes the record and clears the active run', async () => {
    const { cycle } = await cycleWith(2);
    const other = await cycleWith(2, 'Other');
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    expect((await h.discardRun({ cycleId: other.cycle.id })).code).toBe(
      'discarded',
    );
    expect((await getActiveRun()).cycleId).toBe(cycle.id);
    expect((await h.discardRun({ cycleId: cycle.id })).code).toBe('discarded');
    expect((await getRun(cycle.id)).kind).toBe('none');
    expect((await getActiveRun()).cycleId).toBeNull();
    const keys = Object.keys(await browser.storage.local.get(null));
    expect(keys.some((k) => k.startsWith('run:') || k === 'activeRun')).toBe(
      false,
    );
    expect(badges.at(-1)).toMatchObject({ text: '', color: 'idle' });
  });

  it('the badge follows rank, then a check when finished', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    expect(badges.at(-1)).toMatchObject({ text: '1', color: 'running' });
    tick();
    await h.applyOutcome({ outcome: 'W' });
    expect(badges.at(-1)).toMatchObject({ text: '2', color: 'running' });
    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect(badges.at(-1)).toMatchObject({ text: '✓', color: 'done' });
  });
});

describe('the badge agrees through the whole lifecycle', () => {
  it('start, finish, restart, end and discard each rewrite it', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    const last = () => badges.at(-1);

    await h.startRun({ cycleId: cycle.id });
    expect(last()).toMatchObject({ text: '1', color: 'running' });

    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect(last()).toMatchObject({ text: '2', color: 'running' });
    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect(last()).toMatchObject({ text: '✓', color: 'done' });

    // Starting without restart leaves a finished run (and the check) alone.
    await h.startRun({ cycleId: cycle.id });
    expect(last()).toMatchObject({ text: '✓', color: 'done' });

    // Restart replaces it: back to rank 1, running.
    clock.t += 5000;
    expect((await h.startRun({ cycleId: cycle.id, restart: true })).code).toBe(
      'started',
    );
    expect(last()).toMatchObject({ text: '1', color: 'running' });

    // Ending before the finish clears the badge.
    await h.endRun();
    expect(last()).toMatchObject({ text: '', color: 'idle' });

    // Resume is not possible after an end, but a restart is.
    clock.t += 5000;
    await h.startRun({ cycleId: cycle.id, restart: true });
    expect(last()).toMatchObject({ text: '1', color: 'running' });

    await h.discardRun({ cycleId: cycle.id });
    expect(last()).toMatchObject({ text: '', color: 'idle' });
    expect((await getActiveRun()).cycleId).toBeNull();
  });

  it('resuming makes the run active again and shows its rank', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    await browser.storage.local.remove(activeRunKey());
    badges.length = 0;
    expect((await h.startRun({ cycleId: cycle.id })).code).toBe('resumed');
    expect((await getActiveRun()).cycleId).toBe(cycle.id);
    expect(badges.at(-1)).toMatchObject({ text: '2', color: 'running' });
  });
});

describe('what is left in storage', () => {
  const allKeys = async () =>
    Object.keys(await browser.storage.local.get(null));
  const allowed = /^(meta|index|cycle:.+|plan:.+|run:.+|activeRun)$/;

  it('only the known kinds of key exist through a whole run', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'W' });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    await h.setAutoCopy({ value: false });
    await h.endRun();
    const keys = await allKeys();
    for (const key of keys) expect(key).toMatch(allowed);
    expect(keys).toContain(runKey(cycle.id));
    expect(keys).toContain(activeRunKey());
  });

  it('discarding the run, then deleting the cycle, leaves no run key or activeRun', async () => {
    const { cycle } = await cycleWith(2);
    const other = await cycleWith(2, 'Other');
    const h = handlers();
    await h.startRun({ cycleId: cycle.id });
    // The same order the Cycles screen uses: remove the run, then the cycle.
    expect((await h.discardRun({ cycleId: cycle.id })).ok).toBe(true);
    await deleteCycle(cycle.id);
    const keys = await allKeys();
    expect(keys.filter((k) => k.startsWith('run:'))).toEqual([]);
    expect(keys).not.toContain(activeRunKey());
    expect(keys.some((k) => k.includes(cycle.id))).toBe(false);
    for (const key of keys) expect(key).toMatch(allowed);
    expect(keys.some((k) => k.includes(other.cycle.id))).toBe(true);
  });
});

describe('dry run', () => {
  const localRunKeys = async () =>
    Object.keys(await browser.storage.local.get(null)).filter(
      (k) => k.startsWith('run:') || k === 'activeRun',
    );

  it('starts without a checklist and saves nothing to disk', async () => {
    const { cycle } = await cycleWith(3, 'Fall', false);
    const res = await handlers().startDryRun({ cycleId: cycle.id });
    expect(res).toMatchObject({ ok: true, code: 'started' });
    expect((await getDryRun())?.cycleId).toBe(cycle.id);
    expect(await localRunKeys()).toEqual([]);
    expect((await getRun(cycle.id)).kind).toBe('none');
  });

  it('refuses an empty plan and a missing cycle', async () => {
    const { cycle } = await cycleWith(0);
    const h = handlers();
    expect((await h.startDryRun({ cycleId: cycle.id })).code).toBe(
      'empty_plan',
    );
    expect((await h.startDryRun({ cycleId: 'nope' })).code).toBe(
      'cycle_not_found',
    );
    expect(await getDryRun()).toBeNull();
  });

  it('works like a run: outcomes, auto-copy, undo and the shortcut path', async () => {
    const { cycle } = await cycleWith(3);
    const h = handlers();
    await h.startDryRun({ cycleId: cycle.id });
    tick();
    const res = await h.applyOutcome({ outcome: 'R' });
    expect(res).toMatchObject({ ok: true, code: 'applied', copied: true });
    expect(copies.at(-1)).toBe('10002');
    expect((await getDryRun())?.events).toHaveLength(1);
    tick();
    expect((await h.undo()).code).toBe('undone');
    expect((await getDryRun())?.events).toHaveLength(0);
    expect((await h.copyNext()).code).toBe('copied');
    expect(copies.at(-1)).toBe('10001');
    await h.setAutoCopy({ value: false });
    tick();
    copies.length = 0;
    await h.applyOutcome({ outcome: 'W' });
    expect(copies).toEqual([]);
    expect(await localRunKeys()).toEqual([]);
  });

  it('shows the dry badge color and leaves it when done', async () => {
    const { cycle } = await cycleWith(2);
    const h = handlers();
    await h.startDryRun({ cycleId: cycle.id });
    expect(badges.at(-1)).toMatchObject({ text: '1', color: 'dry' });
    await h.endDryRun();
    expect(badges.at(-1)).toMatchObject({ text: '', color: 'idle' });
  });

  it('sits on top of a real run without touching it, then gives it back', async () => {
    const real = await cycleWith(2, 'Real');
    const practice = await cycleWith(2, 'Practice', false);
    const h = handlers();
    await h.startRun({ cycleId: real.cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'R' });
    const before = await stored(real.cycle.id);

    await h.startDryRun({ cycleId: practice.cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'F' });
    expect(await stored(real.cycle.id)).toEqual(before);
    expect((await getActiveRun()).cycleId).toBe(real.cycle.id);
    expect((await getDryRun())?.events).toHaveLength(1);

    await h.endDryRun();
    expect(await getDryRun()).toBeNull();
    tick();
    await h.applyOutcome({ outcome: 'R' });
    expect((await stored(real.cycle.id)).events).toHaveLength(2);
  });

  it('ticks the checklist when every course has been answered, and not before', async () => {
    const { cycle } = await cycleWith(2, 'Fall', false);
    const h = handlers();
    await h.startDryRun({ cycleId: cycle.id });
    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect((await getCycle(cycle.id))?.checklist.dryRunFingerprint).toBeNull();
    tick();
    await h.applyOutcome({ outcome: 'X' });
    expect((await getCycle(cycle.id))?.checklist.dryRunFingerprint).toMatch(
      /^[0-9a-f]{8}$/,
    );
  });

  it('does not tick the checklist when the cycle was deleted meanwhile', async () => {
    const { cycle } = await cycleWith(1);
    const h = handlers();
    await h.startDryRun({ cycleId: cycle.id });
    await deleteCycle(cycle.id);
    tick();
    expect((await h.applyOutcome({ outcome: 'R' })).ok).toBe(true);
  });

  it('is thrown away by starting or resuming a real run', async () => {
    const real = await cycleWith(2, 'Real');
    const h = handlers();
    await h.startDryRun({ cycleId: real.cycle.id });
    expect(await getDryRun()).not.toBeNull();
    await h.startRun({ cycleId: real.cycle.id });
    expect(await getDryRun()).toBeNull();
  });

  it('endDryRun is safe to call twice and never ends a real run', async () => {
    const real = await cycleWith(2, 'Real');
    const h = handlers();
    await h.startRun({ cycleId: real.cycle.id });
    await h.startDryRun({ cycleId: real.cycle.id });
    await h.endDryRun();
    await h.endDryRun();
    expect((await stored(real.cycle.id)).endedAt).toBeNull();
  });

  it('a forgotten dry run expires, so shortcuts go back to the real run', async () => {
    const real = await cycleWith(2, 'Real');
    const h = handlers();
    await h.startRun({ cycleId: real.cycle.id });
    await h.startDryRun({ cycleId: real.cycle.id });
    clock.t += 3 * 60 * 60 * 1000 + 1;
    const res = await h.applyOutcome({ outcome: 'R' });
    expect(res).toMatchObject({ ok: true, code: 'applied' });
    expect(await getDryRun()).toBeNull();
    expect((await stored(real.cycle.id)).events).toHaveLength(1);
  });

  it('ending from the panel while practising leaves the dry run, not the real one', async () => {
    const real = await cycleWith(2, 'Real');
    const h = handlers();
    await h.startRun({ cycleId: real.cycle.id });
    await h.startDryRun({ cycleId: real.cycle.id });
    const res = await h.endRun();
    expect(res).toMatchObject({ ok: true, code: 'ended' });
    expect(await getDryRun()).toBeNull();
    expect((await stored(real.cycle.id)).endedAt).toBeNull();
  });
});

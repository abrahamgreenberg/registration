import { describe, expect, it } from 'vitest';
import { attemptLabel, describeAttempt } from '../describe';
import { initialState, previewOutcome, type RunEvent, replay } from '../engine';
import {
  removeAttempt,
  setAlsoRetire,
  setAttemptRules,
  setGroupNeed,
} from '../plan';
import type { Plan } from '../schema';
import { mkPlan } from './helpers';

/**
 * The pure-logic half of the Phase 2 acceptance script (B1 to B14): the
 * same steps, run on plans instead of clicks.
 */
const base = (): Plan =>
  mkPlan(
    [
      { id: 'A', code: 'A', crn: '11111', groupId: 'g' },
      { id: 'B', code: 'B', crn: '22222', groupId: 'g' },
      { id: 'C', code: 'C', crn: '33333', groupId: 'g' },
      { id: 'D', code: 'D', crn: '44444' },
    ],
    [{ id: 'g', name: 'Gen Ed', need: 1 }],
  );

const drops = (plan: Plan, id: string, state = initialState(plan)) =>
  previewOutcome(plan, state, id, 'R').retires;
const ev = (attemptId: string, outcome: RunEvent['outcome']): RunEvent => ({
  attemptId,
  outcome,
});
const status = (plan: Plan, events: RunEvent[], id: string) =>
  replay(plan, events).byId[id]?.status;

describe('B1 to B6: rules', () => {
  it('B1: A drops its two group mates (chip "R − 2")', () => {
    expect(drops(base(), 'A')).toEqual(['B', 'C']);
  });

  it('B2: W secure says the rest of Gen Ed are dropped', () => {
    const plan = setAttemptRules(base(), 'A', { onWaitlisted: 'secure' });
    expect(plan.attempts[0]?.onWaitlisted).toBe('secure');
    expect(describeAttempt(plan, 'A').onW).toBe(
      'Waitlisted: counts as held, so the rest of Gen Ed are dropped.',
    );
  });

  it('B3: F retry is stored', () => {
    const plan = setAttemptRules(base(), 'D', { onFull: 'retryOnce' });
    expect(plan.attempts[3]?.onFull).toBe('retryOnce');
    expect(describeAttempt(plan, 'D').onF).toContain('tried once more');
  });

  it('B4: need 2 removes the count and says "counts 1 of 2"; back to 1 restores it', () => {
    const two = setGroupNeed(base(), 'g', 2);
    expect(drops(two, 'A')).toEqual([]);
    expect(describeAttempt(two, 'A').onR).toContain('counts 1 of 2');
    const one = setGroupNeed(two, 'g', 1);
    expect(drops(one, 'A')).toEqual(['B', 'C']);
  });

  it('B5: ticking D gives "R − 3"; deleting D removes the tick', () => {
    const ticked = setAlsoRetire(base(), 'A', ['D']);
    expect(drops(ticked, 'A')).toEqual(['B', 'C', 'D']);
    const gone = removeAttempt(ticked, 'D');
    expect(gone.attempts.flatMap((a) => a.onRegistered.alsoRetire)).toEqual([]);
    expect(drops(gone, 'A')).toEqual(['B', 'C']);
  });
});

describe('B8 to B12: the dry run', () => {
  const ticked = () => setAlsoRetire(base(), 'A', ['D']);

  it('B8: next up is A and registering it would drop B, C, D', () => {
    const plan = ticked();
    const state = initialState(plan);
    expect(state.nextUp).toBe('A');
    const names = drops(plan, 'A').map((id) =>
      attemptLabel(
        plan.attempts.find((a) => a.id === id) ?? { code: '', crn: '' },
      ),
    );
    expect(names).toEqual(['B · 22222', 'C · 33333', 'D · 44444']);
  });

  it('B9: R on A drops B, C, D by A and finishes; undo returns to the start', () => {
    const plan = ticked();
    const done = replay(plan, [ev('A', 'R')]);
    expect(done.byId.A?.status).toBe('registered');
    for (const id of ['B', 'C', 'D']) {
      expect(done.byId[id]).toMatchObject({
        status: 'retired',
        retiredBy: 'A',
      });
    }
    expect(done.finished).toBe(true);
    expect(replay(plan, [])).toEqual(initialState(plan));
  });

  it('B10: without the tick, D is offered, retries once, then is full', () => {
    const plan = setAttemptRules(base(), 'D', { onFull: 'retryOnce' });
    const afterA = replay(plan, [ev('A', 'R')]);
    expect(afterA.nextUp).toBe('D');
    const retry = replay(plan, [ev('A', 'R'), ev('D', 'F')]);
    expect(retry.byId.D).toMatchObject({ status: 'open', retryPending: true });
    expect(retry.nextUp).toBe('D');
    const full = replay(plan, [ev('A', 'R'), ev('D', 'F'), ev('D', 'F')]);
    expect(full.byId.D?.status).toBe('full');
    expect(full.finished).toBe(true);
  });

  it('B11: undoing every step, or resetting, gives the start state', () => {
    const plan = ticked();
    const events = [ev('A', 'F'), ev('B', 'X'), ev('C', 'W')];
    for (let n = events.length; n >= 0; n--) {
      const fresh = replay(plan, events.slice(0, n));
      if (n === 0) expect(fresh).toEqual(initialState(plan));
    }
    expect(replay(plan, [])).toEqual(initialState(plan));
  });

  it("B12: W keep on A, then R on B drops C and flags A's waitlist", () => {
    const plan = setAttemptRules(base(), 'A', { onWaitlisted: 'keep' });
    const waitlisted = replay(plan, [ev('A', 'W')]);
    expect(waitlisted.byId.A?.status).toBe('waitlisted');
    expect(waitlisted.byId.B?.status).toBe('open');
    expect(waitlisted.byId.C?.status).toBe('open');
    expect(waitlisted.nextUp).toBe('B');
    const after = replay(plan, [ev('A', 'W'), ev('B', 'R')]);
    expect(after.byId.C?.status).toBe('retired');
    expect(after.byId.A).toMatchObject({
      status: 'retired',
      dropWaitlist: true,
      retiredBy: 'B',
    });
  });
});

describe('B13: editing the plan during a dry run', () => {
  it('replays the same events against an edited plan without throwing', () => {
    const plan = base();
    const events = [ev('A', 'W'), ev('B', 'F'), ev('D', 'X')];
    const renamed = {
      ...plan,
      attempts: plan.attempts.map((a) =>
        a.id === 'C' ? { ...a, code: 'C2' } : a,
      ),
    };
    expect(() => replay(renamed, events)).not.toThrow();
    expect(status(renamed, events, 'A')).toBe('waitlisted');

    const withoutB = removeAttempt(plan, 'B');
    const state = replay(withoutB, events);
    expect(state.rejected).toEqual([
      { index: 1, event: ev('B', 'F'), reason: 'unknown_attempt' },
    ]);
    expect(state.byId.A?.status).toBe('waitlisted');
  });
});

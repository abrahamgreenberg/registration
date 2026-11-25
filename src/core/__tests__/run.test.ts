import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { replay } from '../engine';
import {
  applyOutcome,
  createRun,
  DUPLICATE_WINDOW_MS,
  nextUpAttempt,
  runState,
  summarizeRun,
  undoRun,
} from '../run';
import { Run } from '../runSchema';
import type { Plan } from '../schema';
import { deepFreeze, mkPlan } from './helpers';

const plan = (): Plan =>
  mkPlan(
    [
      { id: 'a', code: 'CS 101', crn: '10001' },
      { id: 'b', code: 'CS 102', crn: '10002', groupId: 'g' },
      { id: 'c', code: 'CS 103', crn: '10003', groupId: 'g' },
      { id: 'd', code: 'CS 104', crn: '10004' },
    ],
    [{ id: 'g', name: 'Core' }],
  );
const T0 = 1_000_000;
const fresh = () => createRun(plan(), 'cyc', T0);
/** Applies outcomes a second apart, so the duplicate guard never fires. */
function play(
  run: Run,
  outcomes: Array<'R' | 'W' | 'F' | 'X'>,
  from = T0 + 10_000,
) {
  return outcomes.reduce(
    (r, outcome, i) => applyOutcome(r, { outcome }, from + i * 1000).run,
    run,
  );
}

describe('createRun', () => {
  it('starts empty, open and with autoCopy on', () => {
    const run = fresh();
    expect(run).toMatchObject({
      cycleId: 'cyc',
      startedAt: T0,
      endedAt: null,
      events: [],
      autoCopy: true,
      lastAppliedAt: 0,
    });
    expect(Run.safeParse(run).success).toBe(true);
  });

  it('snapshots the plan independently of the original', () => {
    const original = plan();
    const run = createRun(original, 'cyc', T0);
    const first = original.attempts[0];
    if (first) first.crn = '99999';
    original.attempts.pop();
    original.groups.length = 0;
    expect(run.plan.attempts).toHaveLength(4);
    expect(run.plan.attempts[0]?.crn).toBe('10001');
    expect(run.plan.groups).toHaveLength(1);
  });

  it('does not change the plan it was given', () => {
    expect(() => createRun(deepFreeze(plan()), 'cyc', T0)).not.toThrow();
  });
});

describe('applyOutcome', () => {
  it.each([
    ['R', 'registered'],
    ['W', 'waitlisted'],
    ['F', 'full'],
    ['X', 'skipped'],
  ] as const)('%s applies to the next-up attempt', (outcome, status) => {
    const { run, result } = applyOutcome(fresh(), { outcome }, T0 + 5000);
    expect(result).toEqual({
      kind: 'applied',
      attemptId: 'a',
      outcome,
      nextUp: 'b',
      finished: false,
    });
    expect(run.events).toEqual([{ attemptId: 'a', outcome }]);
    expect(runState(run).byId.a?.status).toBe(status);
    expect(run.lastAppliedAt).toBe(T0 + 5000);
  });

  it('does not change the run it was given', () => {
    const run = deepFreeze(fresh());
    expect(() => applyOutcome(run, { outcome: 'R' }, T0 + 5000)).not.toThrow();
    expect(run.events).toEqual([]);
  });

  it('accepts a matching expectedAttemptId and rejects a stale one', () => {
    const ok = applyOutcome(
      fresh(),
      { outcome: 'R', expectedAttemptId: 'a' },
      T0 + 5000,
    );
    expect(ok.result.kind).toBe('applied');
    const stale = applyOutcome(
      fresh(),
      { outcome: 'R', expectedAttemptId: 'b' },
      T0 + 5000,
    );
    expect(stale.result).toEqual({ kind: 'stale', nextUp: 'a' });
    expect(stale.run.events).toEqual([]);
  });

  it('ignores the same outcome inside 600 ms, applies it after', () => {
    expect(DUPLICATE_WINDOW_MS).toBe(600);
    const first = applyOutcome(fresh(), { outcome: 'X' }, T0 + 5000).run;
    const early = applyOutcome(first, { outcome: 'X' }, T0 + 5000 + 599);
    expect(early.result).toEqual({ kind: 'ignored_duplicate' });
    expect(early.run).toBe(first);
    const late = applyOutcome(first, { outcome: 'X' }, T0 + 5000 + 601);
    expect(late.result.kind).toBe('applied');
    expect(late.run.events).toHaveLength(2);
  });

  it('does not treat a different outcome as a duplicate', () => {
    const first = applyOutcome(fresh(), { outcome: 'X' }, T0 + 5000).run;
    const next = applyOutcome(first, { outcome: 'R' }, T0 + 5100);
    expect(next.result.kind).toBe('applied');
  });

  it('finishing sets endedAt and further outcomes report finished', () => {
    const done = play(fresh(), ['X', 'X', 'X', 'X']);
    expect(done.endedAt).toBe(T0 + 10_000 + 3000);
    const again = applyOutcome(done, { outcome: 'R' }, T0 + 99_000);
    expect(again.result).toEqual({ kind: 'finished' });
    expect(again.run).toBe(done);
  });

  it('finished is checked before stale', () => {
    const done = play(fresh(), ['X', 'X', 'X', 'X']);
    const r = applyOutcome(
      done,
      { outcome: 'R', expectedAttemptId: 'zzz' },
      T0 + 99_000,
    );
    expect(r.result.kind).toBe('finished');
  });
});

describe('undoRun', () => {
  it('removes the last event and allows an immediate redo', () => {
    const run = applyOutcome(fresh(), { outcome: 'R' }, T0 + 5000).run;
    const { run: undone, undone: event } = undoRun(run);
    expect(event).toEqual({ attemptId: 'a', outcome: 'R' });
    expect(undone.events).toEqual([]);
    expect(undone.lastAppliedAt).toBe(0);
    const redo = applyOutcome(undone, { outcome: 'R' }, T0 + 5001);
    expect(redo.result.kind).toBe('applied');
  });

  it('clears endedAt when a finished run is reopened', () => {
    const done = play(fresh(), ['X', 'X', 'X', 'X']);
    expect(done.endedAt).not.toBeNull();
    const { run } = undoRun(done);
    expect(run.endedAt).toBeNull();
    expect(runState(run).finished).toBe(false);
  });

  it('does nothing with no events', () => {
    const run = fresh();
    expect(undoRun(run)).toEqual({ run, undone: null });
  });

  it('does not change the run it was given', () => {
    const run = deepFreeze(play(fresh(), ['X', 'X']));
    expect(() => undoRun(run)).not.toThrow();
  });
});

describe('replay equivalence', () => {
  it('the full event list replays to the stepwise state', () => {
    const outcomes = ['W', 'R', 'F', 'X'] as const;
    let run = fresh();
    for (let i = 0; i < outcomes.length; i++) {
      run = applyOutcome(
        run,
        { outcome: outcomes[i] ?? 'X' },
        T0 + 10_000 + i * 1000,
      ).run;
      expect(runState(run)).toEqual(replay(run.plan, run.events));
    }
    expect(runState(run).rejected).toEqual([]);
  });
});

describe('summarizeRun and nextUpAttempt', () => {
  // b (group Core) waitlisted keep, then c registers: b is dropped with a
  // waitlist flag. a registered, d never reached before the run was ended.
  const scenario = () => {
    let run = createRun(
      mkPlan(
        [
          { id: 'a', code: 'A', crn: '10001' },
          { id: 'b', code: 'B', crn: '10002', groupId: 'g' },
          { id: 'c', code: 'C', crn: '10003', groupId: 'g' },
          { id: 'd', code: 'D', crn: '10004', groupId: 'g' },
          { id: 'e', code: 'E', crn: '10005' },
          { id: 'f', code: 'F', crn: '10006' },
        ],
        [{ id: 'g', name: 'Core' }],
      ),
      'cyc',
      T0,
    );
    run = play(run, ['R', 'W', 'R', 'F', 'X']);
    return run;
  };

  it('lists each outcome in rank order', () => {
    const s = summarizeRun(scenario());
    expect(s.registered.map((a) => a.id)).toEqual(['a', 'c']);
    expect(s.waitlisted).toEqual([]);
    expect(s.dropWaitlists.map((a) => a.id)).toEqual(['b']);
    expect(s.retired.map((r) => [r.attempt.id, r.by?.id])).toEqual([
      ['b', 'c'],
      ['d', 'c'],
    ]);
    expect(s.full.map((a) => a.id)).toEqual(['e']);
    expect(s.skipped.map((a) => a.id)).toEqual(['f']);
    expect(s.untried).toEqual([]);
    expect(s.finished).toBe(true);
  });

  it('lists what is still open when the run has not finished', () => {
    const run = play(scenario(), []);
    const partial = undoRun(undoRun(run).run).run;
    const s = summarizeRun(partial);
    expect(s.untried.map((a) => a.id)).toEqual(['e', 'f']);
    expect(s.finished).toBe(false);
    expect(nextUpAttempt(partial)?.id).toBe('e');
  });

  it('has no next up once finished', () => {
    expect(nextUpAttempt(scenario())).toBeNull();
  });
});

describe('properties', () => {
  const planArb = fc.integer({ min: 1, max: 8 }).chain((n) => {
    const ids = Array.from({ length: n }, (_, i) => `a${i}`);
    return fc
      .tuple(
        ...ids.map((id) =>
          fc.record({
            id: fc.constant(id),
            groupId: fc.constantFrom<string | null>(null, 'g0', 'g1'),
            onWaitlisted: fc.constantFrom('keep', 'secure' as const),
            onFull: fc.constantFrom('next', 'retryOnce' as const),
            onRegistered: fc.record({
              alsoRetire: fc.subarray([...ids, 'ghost']),
            }),
          }),
        ),
      )
      .map((specs) =>
        mkPlan(specs, [
          { id: 'g0', need: 1 },
          { id: 'g1', need: 2 },
        ]),
      );
  });

  it('applied outcomes always replay without rejected events', () => {
    fc.assert(
      fc.property(
        planArb,
        fc.array(fc.constantFrom('R', 'W', 'F', 'X' as const), {
          maxLength: 40,
        }),
        (p, outcomes) => {
          let run = createRun(p, 'c', 0);
          let t = 10_000;
          for (const outcome of outcomes) {
            t += 1000;
            run = applyOutcome(run, { outcome }, t).run;
            expect(Run.safeParse(run).success).toBe(true);
            expect(replay(run.plan, run.events).rejected).toEqual([]);
          }
          const state = replay(run.plan, run.events);
          expect(run.endedAt !== null).toBe(state.finished);
        },
      ),
      { numRuns: 300 },
    );
  });
});

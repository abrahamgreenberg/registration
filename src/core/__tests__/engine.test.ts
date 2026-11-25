import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyEvent,
  computeNextUp,
  initialState,
  type Outcome,
  previewOutcome,
  type RunEvent,
  type RunState,
  replay,
} from '../engine';
import type { Attempt, Plan } from '../schema';
import { deepFreeze } from './helpers';

type Spec = Partial<Omit<Attempt, 'id'>> & { id: string };

function mk(specs: Spec[], groups: { id: string; need?: number }[] = []): Plan {
  return {
    cycleId: 'c',
    groups: groups.map((g) => ({ id: g.id, name: g.id, need: g.need ?? 1 })),
    attempts: specs.map((s) => ({
      crn: '10000',
      code: '',
      title: '',
      groupId: null,
      note: '',
      onRegistered: { alsoRetire: [] },
      onWaitlisted: 'keep',
      onFull: 'next',
      ...s,
    })),
  };
}

const ev = (attemptId: string, outcome: Outcome): RunEvent => ({
  attemptId,
  outcome,
});
const status = (s: RunState, id: string) => s.byId[id]?.status;

describe('single outcomes on a solo attempt', () => {
  const plan = mk([{ id: 'a' }, { id: 'b' }]);
  it.each([
    ['R', 'registered'],
    ['W', 'waitlisted'],
    ['F', 'full'],
    ['X', 'skipped'],
  ] as const)('%s makes it %s and moves on', (outcome, expected) => {
    const s = replay(plan, [ev('a', outcome)]);
    expect(status(s, 'a')).toBe(expected);
    expect(status(s, 'b')).toBe('open');
    expect(s.nextUp).toBe('b');
    expect(s.finished).toBe(false);
  });

  it('starts with the first attempt next and finishes when none are open', () => {
    expect(initialState(plan).nextUp).toBe('a');
    const s = replay(plan, [ev('a', 'X'), ev('b', 'X')]);
    expect(s.nextUp).toBeNull();
    expect(s.finished).toBe(true);
  });

  it('counts a solo registration as held under its solo key', () => {
    expect(replay(plan, [ev('a', 'R')]).held['solo:a']).toBe(1);
  });
});

describe('group with need 1', () => {
  const plan = mk(
    [
      { id: 'a', groupId: 'g' },
      { id: 'b', groupId: 'g' },
      { id: 'c', groupId: 'g' },
      { id: 'd', groupId: 'g' },
      { id: 'z' },
    ],
    [{ id: 'g' }],
  );

  it('R retires open and waitlisted mates, flagging dropWaitlist', () => {
    const s = replay(plan, [ev('b', 'W'), ev('a', 'R')]);
    expect(status(s, 'a')).toBe('registered');
    expect(status(s, 'b')).toBe('retired');
    expect(s.byId.b).toMatchObject({ dropWaitlist: true, retiredBy: 'a' });
    expect(status(s, 'c')).toBe('retired');
    expect(s.byId.c).toMatchObject({ dropWaitlist: false, retiredBy: 'a' });
    expect(status(s, 'z')).toBe('open');
    expect(s.nextUp).toBe('z');
  });

  it('never retires a registered mate, even when a later one registers', () => {
    const big = mk(
      [
        { id: 'a', groupId: 'g' },
        { id: 'b', groupId: 'g' },
      ],
      [{ id: 'g', need: 2 }],
    );
    const s = replay(big, [ev('a', 'R'), ev('b', 'R')]);
    expect(status(s, 'a')).toBe('registered');
    expect(status(s, 'b')).toBe('registered');
  });

  it('does not retire skipped or full mates', () => {
    const s = replay(plan, [ev('a', 'X'), ev('b', 'F'), ev('c', 'R')]);
    expect(status(s, 'a')).toBe('skipped');
    expect(status(s, 'b')).toBe('full');
    expect(status(s, 'd')).toBe('retired');
  });
});

describe('group with need 2', () => {
  const plan = mk(
    [
      { id: 'a', groupId: 'g' },
      { id: 'b', groupId: 'g' },
      { id: 'c', groupId: 'g' },
      { id: 'd', groupId: 'g' },
    ],
    [{ id: 'g', need: 2 }],
  );
  it('first R retires nobody, the second retires the rest', () => {
    const one = replay(plan, [ev('a', 'R')]);
    expect(['b', 'c', 'd'].map((id) => status(one, id))).toEqual([
      'open',
      'open',
      'open',
    ]);
    expect(one.held.g).toBe(1);
    const two = replay(plan, [ev('a', 'R'), ev('b', 'R')]);
    expect(['c', 'd'].map((id) => status(two, id))).toEqual([
      'retired',
      'retired',
    ]);
    expect(two.held.g).toBe(2);
  });
});

describe('waitlist rules', () => {
  it('W keep leaves mates open and held unchanged', () => {
    const plan = mk(
      [
        { id: 'a', groupId: 'g', onWaitlisted: 'keep' },
        { id: 'b', groupId: 'g' },
      ],
      [{ id: 'g' }],
    );
    const s = replay(plan, [ev('a', 'W')]);
    expect(status(s, 'a')).toBe('waitlisted');
    expect(status(s, 'b')).toBe('open');
    expect(s.held.g).toBe(0);
  });

  it('W secure with need 1 retires mates and counts as held', () => {
    const plan = mk(
      [
        { id: 'a', groupId: 'g', onWaitlisted: 'secure' },
        { id: 'b', groupId: 'g' },
      ],
      [{ id: 'g' }],
    );
    const s = replay(plan, [ev('a', 'W')]);
    expect(status(s, 'a')).toBe('waitlisted');
    expect(status(s, 'b')).toBe('retired');
    expect(s.held.g).toBe(1);
  });

  const need2 = mk(
    [
      { id: 'a', groupId: 'g', onWaitlisted: 'secure' },
      { id: 'b', groupId: 'g', onWaitlisted: 'secure' },
      { id: 'c', groupId: 'g' },
    ],
    [{ id: 'g', need: 2 }],
  );

  it('need 2 takes two secures', () => {
    const one = replay(need2, [ev('a', 'W')]);
    expect(status(one, 'c')).toBe('open');
    const two = replay(need2, [ev('a', 'W'), ev('b', 'W')]);
    expect(status(two, 'c')).toBe('retired');
    // The secured waitlists themselves are kept.
    expect(status(two, 'a')).toBe('waitlisted');
    expect(status(two, 'b')).toBe('waitlisted');
  });

  it('need 2 takes one R plus one secure', () => {
    const s = replay(need2, [ev('a', 'W'), ev('b', 'R')]);
    expect(status(s, 'c')).toBe('retired');
    expect(status(s, 'a')).toBe('waitlisted');
    const t = replay(need2, [ev('b', 'R'), ev('a', 'W')]);
    expect(status(t, 'c')).toBe('retired');
    expect(status(t, 'b')).toBe('registered');
  });

  it('alsoRetire does not apply on W', () => {
    const plan = mk([
      { id: 'a', onWaitlisted: 'secure', onRegistered: { alsoRetire: ['b'] } },
      { id: 'b' },
    ]);
    expect(status(replay(plan, [ev('a', 'W')]), 'b')).toBe('open');
  });
});

describe('alsoRetire', () => {
  const plan = mk([
    { id: 'a', onRegistered: { alsoRetire: ['b', 'c', 'd', 'gone', 'a'] } },
    { id: 'b' },
    { id: 'c' },
    { id: 'd' },
  ]);
  it('retires open and waitlisted ids in other groups', () => {
    const s = replay(plan, [ev('c', 'W'), ev('a', 'R')]);
    expect(status(s, 'b')).toBe('retired');
    expect(s.byId.b?.retiredBy).toBe('a');
    expect(status(s, 'c')).toBe('retired');
    expect(s.byId.c?.dropWaitlist).toBe(true);
    expect(status(s, 'a')).toBe('registered');
  });
  it('leaves registered attempts alone and ignores unknown ids', () => {
    const s = replay(plan, [ev('d', 'R'), ev('a', 'R')]);
    expect(status(s, 'd')).toBe('registered');
    expect(status(s, 'b')).toBe('retired');
    expect(Object.keys(s.byId).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('retryOnce', () => {
  const plan = mk([{ id: 'a', onFull: 'retryOnce' }, { id: 'b' }, { id: 'c' }]);
  it('offers the attempt again after everything else, then gives up', () => {
    let s = replay(plan, [ev('a', 'F')]);
    expect(s.byId.a).toMatchObject({ status: 'open', retryPending: true });
    expect(s.nextUp).toBe('b');
    s = applyEvent(plan, s, ev('b', 'X'));
    s = applyEvent(plan, s, ev('c', 'X'));
    expect(s.nextUp).toBe('a');
    expect(s.finished).toBe(false);
    s = applyEvent(plan, s, ev('a', 'F'));
    expect(s.byId.a).toMatchObject({ status: 'full', retryPending: false });
    expect(s.finished).toBe(true);
  });
  it('clears retryPending on R, W or X', () => {
    for (const o of ['R', 'W', 'X'] as const) {
      const s = replay(plan, [ev('a', 'F'), ev('a', o)]);
      expect(s.byId.a?.retryPending).toBe(false);
      expect(s.rejected).toEqual([]);
    }
  });
  it('onFull next goes straight to full', () => {
    expect(status(replay(mk([{ id: 'a' }]), [ev('a', 'F')]), 'a')).toBe('full');
  });
  it('computeNextUp prefers fresh attempts over retries', () => {
    const s = replay(plan, [ev('a', 'F')]);
    expect(computeNextUp(plan, s.byId)).toBe('b');
  });
});

describe('rejected events', () => {
  const plan = mk(
    [
      { id: 'a' },
      { id: 'b' },
      { id: 'c', groupId: 'g' },
      { id: 'd', groupId: 'g' },
    ],
    [{ id: 'g' }],
  );
  it('records unknown ids and leaves everything else unchanged', () => {
    const before = initialState(plan);
    const after = applyEvent(plan, before, ev('nope', 'R'), 3);
    expect(after.rejected).toEqual([
      { index: 3, event: ev('nope', 'R'), reason: 'unknown_attempt' },
    ]);
    expect({ ...after, rejected: [] }).toEqual(before);
  });
  it('rejects events on retired and registered attempts', () => {
    const s = replay(plan, [ev('c', 'R'), ev('d', 'R'), ev('c', 'X')]);
    expect(s.rejected.map((r) => [r.index, r.reason])).toEqual([
      [1, 'not_actionable'],
      [2, 'not_actionable'],
    ]);
    expect(status(s, 'c')).toBe('registered');
    expect(status(s, 'd')).toBe('retired');
  });
  it('rejects further events on waitlisted, skipped and final-full attempts', () => {
    const s = replay(plan, [
      ev('a', 'W'),
      ev('a', 'R'),
      ev('b', 'X'),
      ev('b', 'F'),
    ]);
    expect(s.rejected).toHaveLength(2);
    expect(status(s, 'a')).toBe('waitlisted');
    expect(status(s, 'b')).toBe('skipped');
  });
  it('allows acting out of order', () => {
    const s = replay(plan, [ev('b', 'R')]);
    expect(status(s, 'b')).toBe('registered');
    expect(s.nextUp).toBe('a');
    expect(s.rejected).toEqual([]);
  });
});

describe('undo equivalence', () => {
  const plan = mk(
    [
      { id: 'a', groupId: 'g', onFull: 'retryOnce' },
      { id: 'b', groupId: 'g', onWaitlisted: 'secure' },
      { id: 'c', groupId: 'g' },
      { id: 'd', onRegistered: { alsoRetire: ['e'] } },
      { id: 'e' },
      { id: 'f' },
    ],
    [{ id: 'g', need: 2 }],
  );
  const events = [
    ev('a', 'F'),
    ev('d', 'R'),
    ev('b', 'W'),
    ev('f', 'X'),
    ev('a', 'R'),
    ev('c', 'R'),
  ];
  it('replay without the last event equals the state before it', () => {
    let state = initialState(plan);
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      if (!event) throw new Error('missing event');
      const before = state;
      state = applyEvent(plan, state, event, i);
      expect(replay(plan, events.slice(0, i))).toEqual(before);
    }
  });
});

describe('previewOutcome', () => {
  const plan = mk(
    [
      { id: 'a', groupId: 'g', onRegistered: { alsoRetire: ['d'] } },
      { id: 'b', groupId: 'g', onWaitlisted: 'secure', onFull: 'retryOnce' },
      { id: 'c', groupId: 'g' },
      { id: 'd' },
    ],
    [{ id: 'g' }],
  );
  it('matches applyEvent for every outcome on every attempt', () => {
    const states = [
      initialState(plan),
      replay(plan, [ev('d', 'R')]),
      replay(plan, [ev('b', 'F')]),
    ];
    for (const state of states) {
      for (const a of plan.attempts) {
        for (const o of ['R', 'W', 'F', 'X'] as const) {
          const p = previewOutcome(plan, state, a.id, o);
          const next = applyEvent(plan, state, ev(a.id, o));
          const rejected = next.rejected.length > state.rejected.length;
          expect(p.rejected).toBe(rejected);
          if (rejected) continue;
          expect(p.becomes).toBe(next.byId[a.id]?.status);
          expect(p.retires.sort()).toEqual(
            plan.attempts
              .filter(
                (x) =>
                  x.id !== a.id &&
                  next.byId[x.id]?.status === 'retired' &&
                  state.byId[x.id]?.status !== 'retired',
              )
              .map((x) => x.id)
              .sort(),
          );
          expect(p.countsTowardNeed).toBe(
            o === 'R' || (o === 'W' && a.onWaitlisted === 'secure'),
          );
        }
      }
    }
  });
  it('says what registering retires', () => {
    const p = previewOutcome(plan, initialState(plan), 'a', 'R');
    expect(p).toEqual({
      becomes: 'registered',
      retires: ['b', 'c', 'd'],
      countsTowardNeed: true,
      rejected: false,
    });
  });
});

describe('properties', () => {
  const planArb = fc
    .record({
      n: fc.integer({ min: 1, max: 8 }),
      needs: fc.array(fc.integer({ min: 1, max: 3 }), {
        minLength: 0,
        maxLength: 3,
      }),
    })
    .chain(({ n, needs }) => {
      const ids = Array.from({ length: n }, (_, i) => `a${i}`);
      const groupIds = needs.map((_, i) => `g${i}`);
      const attempt = (id: string) =>
        fc.record({
          id: fc.constant(id),
          groupId: fc.constantFrom<string | null>(null, ...groupIds),
          onRegistered: fc.record({
            alsoRetire: fc.subarray([...ids, 'ghost']),
          }),
          onWaitlisted: fc.constantFrom('keep', 'secure' as const),
          onFull: fc.constantFrom('next', 'retryOnce' as const),
        });
      return fc.tuple(...ids.map(attempt)).map((specs) =>
        mk(
          specs as Spec[],
          needs.map((need, i) => ({ id: `g${i}`, need })),
        ),
      );
    });
  const eventsArb = (plan: Plan) =>
    fc.array(
      fc.record({
        attemptId: fc.constantFrom('ghost', ...plan.attempts.map((a) => a.id)),
        outcome: fc.constantFrom<Outcome>('R', 'W', 'F', 'X'),
      }),
      { maxLength: 30 },
    );

  it('keeps its invariants over random plans and event lists', () => {
    fc.assert(
      fc.property(
        planArb.chain((plan) => fc.tuple(fc.constant(plan), eventsArb(plan))),
        ([plan, events]) => {
          deepFreeze(plan);
          let state = deepFreeze(initialState(plan));
          for (let i = 0; i < events.length; i++) {
            const event = events[i];
            if (!event) throw new Error('missing event');
            const next = deepFreeze(applyEvent(plan, state, event, i));
            for (const [id, was] of Object.entries(state.byId)) {
              if (was.status === 'registered') {
                expect(next.byId[id]?.status).toBe('registered');
              }
            }
            const up = next.nextUp;
            expect(up === null || next.byId[up]?.status === 'open').toBe(true);
            expect(next.finished).toBe(up === null);
            state = next;
          }
          expect(replay(plan, events)).toEqual(state);
          expect(replay(plan, events)).toEqual(replay(plan, events));
        },
      ),
      { numRuns: 300 },
    );
  });
});

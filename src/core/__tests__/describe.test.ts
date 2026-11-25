import { describe, expect, it } from 'vitest';
import { attemptLabel, describeAttempt } from '../describe';
import { initialState, previewOutcome } from '../engine';
import { mkPlan } from './helpers';

describe('attemptLabel', () => {
  it('joins code and CRN, or falls back to the CRN', () => {
    expect(attemptLabel({ code: 'CS 101', crn: '12345' })).toBe(
      'CS 101 · 12345',
    );
    expect(attemptLabel({ code: '  ', crn: '12345' })).toBe('12345');
  });
});

const genEd = (need: number, over: Record<string, object> = {}) =>
  mkPlan(
    [
      { id: 'a', code: 'CS 101', crn: '12345', groupId: 'g', ...over.a },
      { id: 'b', code: 'CS 102', crn: '23456', groupId: 'g', ...over.b },
      { id: 'c', code: 'CS 103', crn: '34567', groupId: 'g', ...over.c },
    ],
    [{ id: 'g', name: 'Gen Ed', need }],
  );

describe('describeAttempt', () => {
  it('solo attempt', () => {
    const plan = mkPlan([{ id: 'a' }, { id: 'b' }]);
    expect(describeAttempt(plan, 'a')).toEqual({
      onR: 'Registered: nothing else is dropped.',
      onW: 'Waitlisted: nothing else changes.',
      onF: 'Full: moves on to the next course.',
      groupLine: null,
    });
  });

  it('solo attempt with secure waitlist', () => {
    const plan = mkPlan([{ id: 'a', onWaitlisted: 'secure' }]);
    expect(describeAttempt(plan, 'a').onW).toBe('Waitlisted: counts as held.');
  });

  it('group of 3, need 1, keep', () => {
    const d = describeAttempt(genEd(1), 'a');
    expect(d.onR).toBe(
      'Registered: drops CS 102 · 23456 and CS 103 · 34567 (same requirement, Gen Ed).',
    );
    expect(d.onW).toBe('Waitlisted: keeps trying the others in Gen Ed.');
    expect(d.groupLine).toBe('Gen Ed, needs 1 of 3');
  });

  it('group of 3, need 1, secure', () => {
    const d = describeAttempt(genEd(1, { a: { onWaitlisted: 'secure' } }), 'a');
    expect(d.onW).toBe(
      'Waitlisted: counts as held, so the rest of Gen Ed are dropped.',
    );
  });

  it('group with need 2', () => {
    const d = describeAttempt(genEd(2, { a: { onWaitlisted: 'secure' } }), 'a');
    expect(d.onR).toBe(
      'Registered: counts 1 of 2 for Gen Ed. Once 2 are held, the rest are dropped.',
    );
    expect(d.onW).toBe('Waitlisted: counts as held (1 of 2).');
    expect(d.groupLine).toBe('Gen Ed, needs 2 of 3');
  });

  it('extra retire list, solo and in a group', () => {
    const solo = mkPlan([
      { id: 'a', code: 'A', crn: '11111', onRegistered: { alsoRetire: ['b'] } },
      { id: 'b', code: 'B', crn: '22222' },
    ]);
    expect(describeAttempt(solo, 'a').onR).toBe(
      'Registered: drops B · 22222 (set to drop with this one).',
    );
    const grouped = genEd(1, { a: { onRegistered: { alsoRetire: ['x'] } } });
    grouped.attempts.push(
      ...mkPlan([{ id: 'x', code: 'X', crn: '99999' }]).attempts,
    );
    expect(describeAttempt(grouped, 'a').onR).toBe(
      'Registered: drops CS 102 · 23456 and CS 103 · 34567 (same requirement, Gen Ed), and X · 99999 (set to drop with this one).',
    );
    const two = genEd(2, { a: { onRegistered: { alsoRetire: ['x'] } } });
    two.attempts.push(
      ...mkPlan([{ id: 'x', code: 'X', crn: '99999' }]).attempts,
    );
    expect(describeAttempt(two, 'a').onR).toContain(
      ' Also drops X · 99999 (set to drop with this one).',
    );
  });

  it('retryOnce', () => {
    const plan = mkPlan([{ id: 'a', onFull: 'retryOnce' }]);
    expect(describeAttempt(plan, 'a').onF).toBe(
      'Full: moves on, and is tried once more after the rest.',
    );
  });

  it('long lists say "and N more"', () => {
    const plan = mkPlan(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({
        id,
        code: `C${i}`,
        groupId: 'g',
      })),
      [{ id: 'g', name: 'Big', need: 1 }],
    );
    expect(describeAttempt(plan, 'a').onR).toBe(
      'Registered: drops C1 · 10002, C2 · 10003, C3 · 10004 and 2 more (same requirement, Big).',
    );
  });

  it('throws for an unknown attempt', () => {
    expect(() => describeAttempt(mkPlan([]), 'zzz')).toThrow();
  });
});

describe('describe agrees with the engine (need 1)', () => {
  const plans = [
    genEd(1),
    mkPlan([
      {
        id: 'a',
        code: 'A',
        crn: '11111',
        onRegistered: { alsoRetire: ['b', 'c'] },
      },
      { id: 'b', code: 'B', crn: '22222' },
      { id: 'c', code: 'C', crn: '33333' },
    ]),
    mkPlan(
      [
        {
          id: 'a',
          code: 'A',
          crn: '11111',
          groupId: 'g1',
          onRegistered: { alsoRetire: ['d'] },
        },
        { id: 'b', code: 'B', crn: '22222', groupId: 'g1' },
        { id: 'c', code: 'C', crn: '33333', groupId: 'g2' },
        { id: 'd', code: 'D', crn: '44444', groupId: 'g2' },
      ],
      [
        { id: 'g1', name: 'One' },
        { id: 'g2', name: 'Two' },
      ],
    ),
  ];
  it('lists exactly the attempts the engine would retire', () => {
    for (const plan of plans) {
      const start = initialState(plan);
      for (const a of plan.attempts) {
        const retires = previewOutcome(plan, start, a.id, 'R').retires;
        const { onR } = describeAttempt(plan, a.id);
        for (const other of plan.attempts) {
          const label = attemptLabel(other);
          expect(onR.includes(label), `${a.id} -> ${other.id}: ${onR}`).toBe(
            retires.includes(other.id),
          );
        }
      }
    }
  });
});

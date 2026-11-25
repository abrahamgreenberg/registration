import { describe, expect, it } from 'vitest';
import { emptyPlan, setAttemptRules } from '../plan';
import { notReadyReason, planFingerprint, readiness } from '../readiness';
import type { Cycle } from '../schema';
import { at, mkPlan, planWith } from './helpers';

const cycle = (checklist: Partial<Cycle['checklist']> = {}): Cycle => ({
  id: 'c1',
  name: 'Fall',
  kind: 'priority',
  opensAt: '2027-01-10T12:00:00.000Z',
  timeZone: 'America/New_York',
  checklist: {
    coursesAdded: false,
    remindersSet: false,
    dryRunFingerprint: null,
    ...checklist,
  },
  createdAt: 0,
  updatedAt: 0,
});

const plan = planWith([{ crn: '11111' }, { crn: '22222' }]);

describe('planFingerprint', () => {
  it('is stable for the same plan and ignores internal ids', () => {
    const a = mkPlan([
      { id: 'a1', crn: '11111' },
      { id: 'a2', crn: '22222' },
    ]);
    const b = mkPlan([
      { id: 'zzz', crn: '11111' },
      { id: 'yyy', crn: '22222' },
    ]);
    expect(planFingerprint(a)).toBe(planFingerprint(b));
    expect(planFingerprint(a)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('changes when the order, a rule, a course or a group changes', () => {
    const base = mkPlan([
      { id: 'a1', crn: '11111' },
      { id: 'a2', crn: '22222' },
    ]);
    const swapped = mkPlan([
      { id: 'a2', crn: '22222' },
      { id: 'a1', crn: '11111' },
    ]);
    const rule = setAttemptRules(base, 'a1', { onFull: 'retryOnce' });
    const added = mkPlan([
      { id: 'a1', crn: '11111' },
      { id: 'a2', crn: '22222' },
      { id: 'a3', crn: '33333' },
    ]);
    const grouped = mkPlan(
      [
        { id: 'a1', crn: '11111', groupId: 'g' },
        { id: 'a2', crn: '22222' },
      ],
      [{ id: 'g', name: 'Gen Ed', need: 1 }],
    );
    const prints = [base, swapped, rule, added, grouped].map(planFingerprint);
    expect(new Set(prints).size).toBe(prints.length);
  });

  it('changes when a group need changes', () => {
    const one = mkPlan(
      [{ id: 'a', crn: '11111', groupId: 'g' }],
      [{ id: 'g', name: 'G', need: 1 }],
    );
    const two = mkPlan(
      [{ id: 'a', crn: '11111', groupId: 'g' }],
      [{ id: 'g', name: 'G', need: 2 }],
    );
    expect(planFingerprint(one)).not.toBe(planFingerprint(two));
  });
});

describe('readiness', () => {
  it('has the three steps in order, none done on a new cycle', () => {
    const r = readiness(cycle(), plan);
    expect(r.items.map((i) => i.id)).toEqual([
      'courses',
      'dryRun',
      'reminders',
    ]);
    expect(r.items.map((i) => i.manual)).toEqual([true, false, true]);
    expect(r.doneCount).toBe(0);
    expect(r.ready).toBe(false);
  });

  it('is ready only when all three are done', () => {
    const done = cycle({
      coursesAdded: true,
      remindersSet: true,
      dryRunFingerprint: planFingerprint(plan),
    });
    expect(readiness(done, plan)).toMatchObject({ doneCount: 3, ready: true });
    for (const missing of [
      { coursesAdded: false },
      { remindersSet: false },
      { dryRunFingerprint: null },
    ]) {
      expect(
        readiness(
          { ...done, checklist: { ...done.checklist, ...missing } },
          plan,
        ).ready,
      ).toBe(false);
    }
  });

  it('ticks the dry run by itself, and un-ticks it when the plan changes', () => {
    const rehearsed = cycle({ dryRunFingerprint: planFingerprint(plan) });
    expect(readiness(rehearsed, plan).items[1]).toMatchObject({ done: true });

    const edited = setAttemptRules(plan, at(plan, 0).id, {
      onFull: 'retryOnce',
    });
    const stale = readiness(rehearsed, edited).items[1];
    expect(stale?.done).toBe(false);
    expect(stale?.note).toMatch(/run it again/i);
  });

  it('shows no stale note before any dry run was done', () => {
    expect(readiness(cycle(), plan).items[1]?.note).toBeUndefined();
  });

  it('cannot tick "added all your courses" with no courses', () => {
    const empty = emptyPlan('c1');
    const r = readiness(cycle({ coursesAdded: true }), empty);
    expect(r.items[0]).toMatchObject({ done: false });
    expect(r.items[0]?.blockedReason).toBeTruthy();
    expect(r.ready).toBe(false);
  });

  it('never counts a dry run of an empty plan', () => {
    const empty = emptyPlan('c1');
    const r = readiness(
      cycle({ dryRunFingerprint: planFingerprint(empty) }),
      empty,
    );
    expect(r.items[1]?.done).toBe(false);
  });
});

describe('notReadyReason', () => {
  it('is undefined when ready and counts the steps left otherwise', () => {
    const done = cycle({
      coursesAdded: true,
      remindersSet: true,
      dryRunFingerprint: planFingerprint(plan),
    });
    expect(notReadyReason(readiness(done, plan))).toBeUndefined();
    expect(notReadyReason(readiness(cycle(), plan))).toBe(
      'Not ready yet: 3 steps left on the checklist',
    );
    expect(
      notReadyReason(
        readiness(cycle({ coursesAdded: true, remindersSet: true }), plan),
      ),
    ).toBe('Not ready yet: 1 step left on the checklist');
  });
});

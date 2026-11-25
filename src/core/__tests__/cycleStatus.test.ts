import { describe, expect, it } from 'vitest';
import { cycleStatus } from '../cycleStatus';
import { emptyPlan } from '../plan';
import { planFingerprint } from '../readiness';
import type { Cycle } from '../schema';
import { planWith } from './helpers';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const cycle = (over: Partial<Cycle> = {}): Cycle => ({
  id: 'c1',
  name: 'Fall',
  kind: 'priority',
  opensAt: '2026-07-01T12:00:00.000Z',
  timeZone: 'America/New_York',
  checklist: {
    coursesAdded: false,
    remindersSet: false,
    dryRunFingerprint: null,
  },
  createdAt: 0,
  updatedAt: 0,
  ...over,
});
const full = planWith([{ crn: '11111' }]);
const done = {
  coursesAdded: true,
  remindersSet: true,
  dryRunFingerprint: planFingerprint(full),
};

describe('cycleStatus', () => {
  it('is empty with no attempts', () => {
    expect(cycleStatus(cycle(), emptyPlan('c1'), NOW)).toBe('empty');
  });
  it('is empty even if every step is ticked', () => {
    expect(cycleStatus(cycle({ checklist: done }), emptyPlan('c1'), NOW)).toBe(
      'empty',
    );
  });
  it('is draft (not ready) with courses but an unfinished checklist', () => {
    expect(cycleStatus(cycle(), full, NOW)).toBe('draft');
  });
  it('is ready once every step of the checklist is done', () => {
    expect(cycleStatus(cycle({ checklist: done }), full, NOW)).toBe('ready');
  });
  it('past wins over everything', () => {
    const past = cycle({
      opensAt: '2026-05-01T00:00:00.000Z',
      checklist: done,
    });
    expect(cycleStatus(past, full, NOW)).toBe('past');
    expect(cycleStatus(past, emptyPlan('c1'), NOW)).toBe('past');
  });
  it('is not past at exactly the opening instant', () => {
    expect(
      cycleStatus(cycle({ opensAt: new Date(NOW).toISOString() }), full, NOW),
    ).toBe('draft');
  });
});

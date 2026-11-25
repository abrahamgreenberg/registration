import { describe, expect, it } from 'vitest';
import { Attempt, Cycle, Plan } from '../schema';

describe('schema', () => {
  it('fills defaults for an attempt with only id and crn', () => {
    expect(Attempt.parse({ id: 'a', crn: '12345' })).toEqual({
      id: 'a',
      crn: '12345',
      code: '',
      title: '',
      groupId: null,
      note: '',
      onRegistered: { alsoRetire: [] },
      onWaitlisted: 'keep',
      onFull: 'next',
    });
  });
  it('rejects a bad CRN', () => {
    expect(Attempt.safeParse({ id: 'a', crn: '1234' }).success).toBe(false);
  });
  it('rejects an empty cycle name and a bad datetime', () => {
    const base = {
      id: 'c',
      kind: 'open',
      opensAt: '2026-01-12T12:00:00.000Z',
      timeZone: 'UTC',
      createdAt: 0,
      updatedAt: 0,
    };
    expect(Cycle.safeParse({ ...base, name: 'Fall' }).success).toBe(true);
    expect(Cycle.safeParse({ ...base, name: '' }).success).toBe(false);
    expect(
      Cycle.safeParse({ ...base, name: 'x', opensAt: 'nope' }).success,
    ).toBe(false);
  });
  it('parses a plan', () => {
    expect(
      Plan.safeParse({ cycleId: 'c', groups: [], attempts: [] }).success,
    ).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { KIND_INFO, KIND_LABELS, KINDS } from '../kinds';
import { Cycle } from '../schema';

describe('cycle kinds', () => {
  it('explains every kind the schema allows', () => {
    expect([...KINDS].sort()).toEqual([...Cycle.shape.kind.options].sort());
    for (const kind of KINDS) {
      expect(KIND_INFO[kind].label).toBeTruthy();
      expect(KIND_INFO[kind].short.length).toBeGreaterThan(5);
      expect(KIND_INFO[kind].long.length).toBeGreaterThan(40);
      expect(KIND_LABELS[kind]).toBe(KIND_INFO[kind].label);
    }
  });
});

describe('Cycle schema', () => {
  const stored = {
    id: 'c',
    name: 'Fall',
    kind: 'open',
    opensAt: '2027-01-10T12:00:00.000Z',
    timeZone: 'UTC',
    createdAt: 1,
    updatedAt: 1,
  };

  it('reads a cycle saved before the checklist existed (with the old ready flag)', () => {
    const cycle = Cycle.parse({ ...stored, ready: true });
    expect(cycle.checklist).toEqual({
      coursesAdded: false,
      remindersSet: false,
      dryRunFingerprint: null,
    });
    expect('ready' in cycle).toBe(false);
  });

  it('fills in missing checklist fields', () => {
    expect(
      Cycle.parse({ ...stored, checklist: { remindersSet: true } }).checklist,
    ).toEqual({
      coursesAdded: false,
      remindersSet: true,
      dryRunFingerprint: null,
    });
  });
});

import { describe, expect, it } from 'vitest';
import type { Cycle } from '../../../core/schema';
import { sortCycles } from './CyclesScreen';

const cycle = (id: string, opensAt: string, createdAt = 0): Cycle => ({
  id,
  name: id,
  kind: 'open',
  opensAt,
  timeZone: 'UTC',
  checklist: {
    coursesAdded: false,
    remindersSet: false,
    dryRunFingerprint: null,
  },
  createdAt,
  updatedAt: 0,
});

describe('sortCycles', () => {
  it('puts the latest opening first, past or not', () => {
    const sorted = sortCycles([
      cycle('past-late', '2026-05-20T00:00:00.000Z'),
      cycle('later', '2026-09-01T00:00:00.000Z'),
      cycle('past-early', '2026-01-01T00:00:00.000Z'),
      cycle('soon', '2026-06-02T00:00:00.000Z'),
    ]);
    expect(sorted.map((c) => c.id)).toEqual([
      'later',
      'soon',
      'past-late',
      'past-early',
    ]);
  });

  it('breaks ties with the newest created first and does not mutate the input', () => {
    const input = [
      cycle('a', '2026-07-01T00:00:00.000Z', 1),
      cycle('b', '2026-07-01T00:00:00.000Z', 2),
    ];
    expect(sortCycles(input).map((c) => c.id)).toEqual(['b', 'a']);
    expect(input.map((c) => c.id)).toEqual(['a', 'b']);
  });
});

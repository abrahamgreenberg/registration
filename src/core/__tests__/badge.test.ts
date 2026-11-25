import { describe, expect, it } from 'vitest';
import { badgeFor } from '../badge';
import { applyOutcome, createRun } from '../run';
import type { Run } from '../runSchema';
import { mkPlan } from './helpers';

const fresh = (): Run =>
  createRun(
    mkPlan([
      { id: 'a', code: 'CS 101', crn: '12345' },
      { id: 'b', code: 'CS 102', crn: '23456' },
      { id: 'c', code: 'CS 103', crn: '34567' },
    ]),
    'cyc',
    1000,
  );
const step = (run: Run, outcome: 'R' | 'W' | 'F' | 'X', at: number) =>
  applyOutcome(run, { outcome }, at).run;

describe('badgeFor', () => {
  it('is empty with no run', () => {
    expect(badgeFor(null)).toEqual({
      text: '',
      color: 'idle',
      title: 'Registration Copilot',
    });
  });

  it('shows the 1-based rank of the next course while running', () => {
    expect(badgeFor(fresh())).toEqual({
      text: '1',
      color: 'running',
      title: 'Registration Copilot: next is CS 101 · 12345',
    });
    const after = step(fresh(), 'R', 5000);
    expect(badgeFor(after)).toMatchObject({
      text: '2',
      color: 'running',
      title: 'Registration Copilot: next is CS 102 · 23456',
    });
  });

  it('follows the next-up course, not the count of steps', () => {
    // Skipping a course moves next up to rank 3 only after rank 2 is settled.
    let run = step(fresh(), 'X', 5000);
    run = step(run, 'W', 6000);
    expect(badgeFor(run).text).toBe('3');
  });

  it('shows a check when the run has finished', () => {
    let run = fresh();
    for (let i = 0; i < 3; i++) run = step(run, 'X', 5000 + i * 1000);
    expect(badgeFor(run)).toEqual({
      text: '✓',
      color: 'done',
      title: 'Run finished',
    });
  });

  it('is empty for a run that was ended before it finished', () => {
    const ended = { ...step(fresh(), 'R', 5000), endedAt: 9000 };
    expect(badgeFor(ended)).toMatchObject({ text: '', color: 'idle' });
  });

  it('does not change the run', () => {
    const run = Object.freeze(fresh());
    expect(() => badgeFor(run)).not.toThrow();
  });
});

describe('badgeFor a dry run', () => {
  it('uses the dry color and says it is practice', () => {
    const info = badgeFor(fresh(), true);
    expect(info).toMatchObject({ text: '1', color: 'dry' });
    expect(info.title).toMatch(/dry run/i);
  });

  it('shows a check in the dry color when finished, and nothing when ended', () => {
    let finished = fresh();
    for (const t of [1, 2, 3]) finished = step(finished, 'R', t * 1000);
    expect(badgeFor(finished, true)).toMatchObject({ text: '✓', color: 'dry' });
    expect(badgeFor({ ...fresh(), endedAt: 5 }, true)).toMatchObject({
      text: '',
      color: 'idle',
    });
  });
});

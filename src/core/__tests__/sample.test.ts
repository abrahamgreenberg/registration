import { describe, expect, it } from 'vitest';
import { initialState, replay } from '../engine';
import { groupSummary } from '../plan';
import { samplePlan } from '../sample';
import { Plan } from '../schema';

describe('samplePlan', () => {
  const plan = samplePlan('c1');

  it('is a valid plan for the given cycle', () => {
    expect(Plan.safeParse(plan).success).toBe(true);
    expect(plan.cycleId).toBe('c1');
  });

  it('has a varied mix of rules and groups', () => {
    expect(plan.attempts).toHaveLength(9);
    expect(groupSummary(plan).map((g) => [g.name, g.need, g.size])).toEqual([
      ['Gen Ed', 2, 3],
      ['Science', 1, 2],
    ]);
    expect(plan.attempts.some((a) => a.onFull === 'retryOnce')).toBe(true);
    expect(plan.attempts.some((a) => a.onWaitlisted === 'secure')).toBe(true);
    expect(plan.attempts.some((a) => a.note !== '')).toBe(true);
  });

  it('links alsoRetire only to attempts that exist', () => {
    const ids = new Set(plan.attempts.map((a) => a.id));
    const links = plan.attempts.flatMap((a) => a.onRegistered.alsoRetire);
    expect(links.length).toBeGreaterThan(0);
    for (const id of links) expect(ids.has(id)).toBe(true);
  });

  it('has unique ids and runs through the engine', () => {
    expect(new Set(plan.attempts.map((a) => a.id)).size).toBe(9);
    expect(initialState(plan).nextUp).toBe(plan.attempts[0]?.id);
    const events = plan.attempts.map((a) => ({
      attemptId: a.id,
      outcome: 'R' as const,
    }));
    expect(() => replay(plan, events)).not.toThrow();
  });
});

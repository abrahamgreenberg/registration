import { readiness } from './readiness';
import type { Cycle, Plan } from './schema';

export type CycleStatus = 'empty' | 'draft' | 'ready' | 'past';

export function cycleStatus(
  cycle: Cycle,
  plan: Plan,
  now: number,
): CycleStatus {
  if (Date.parse(cycle.opensAt) < now) return 'past';
  if (plan.attempts.length === 0) return 'empty';
  return readiness(cycle, plan).ready ? 'ready' : 'draft';
}

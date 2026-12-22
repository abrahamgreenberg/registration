import { samplePlan } from '../core/sample';
import type { Cycle } from '../core/schema';
import { createCycle, savePlan } from './repo';

/** A new cycle, opening tomorrow, full of made-up courses, groups and rules. */
export async function createSampleCycle(name: string): Promise<Cycle> {
  const cycle = await createCycle({
    name,
    kind: 'priority',
    opensAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  await savePlan(samplePlan(cycle.id));
  return cycle;
}

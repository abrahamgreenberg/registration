import { useEffect, useState } from 'react';
import type { Cycle, Plan } from '../../core/schema';
import { getPlans } from '../../data/repo';

/**
 * Plans for the given cycles, keyed by cycle id. Empty until the first read
 * finishes; reloads whenever the `cycles` array changes (a plan save also bumps
 * its cycle's updatedAt, so useCycles refreshes then).
 */
export function usePlans(cycles: Cycle[]): Record<string, Plan> {
  const [plans, setPlans] = useState<Record<string, Plan>>({});

  useEffect(() => {
    let active = true;
    getPlans(cycles.map((c) => c.id)).then(
      (next) => {
        if (active) setPlans(next);
      },
      (error: unknown) => console.error('Could not read plans', error),
    );
    return () => {
      active = false;
    };
  }, [cycles]);

  return plans;
}

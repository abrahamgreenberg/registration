import { useEffect, useState } from 'react';
import type { Plan } from '../../core/schema';
import { getPlan, onPlanChanged } from '../../data/repo';

export type UsePlan = {
  loading: boolean;
  data: Plan | null;
  error: Error | null;
};

export function usePlan(cycleId: string): UsePlan {
  const [state, setState] = useState<UsePlan>({
    loading: true,
    data: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    let latest = 0;
    setState({ loading: true, data: null, error: null });
    const load = () => {
      const request = ++latest;
      getPlan(cycleId).then(
        (plan) => {
          if (active && request === latest) {
            setState({ loading: false, data: plan, error: null });
          }
        },
        (error: unknown) => {
          if (active && request === latest) {
            setState({
              loading: false,
              data: null,
              error: error instanceof Error ? error : new Error(String(error)),
            });
          }
        },
      );
    };
    load();
    const unsubscribe = onPlanChanged(cycleId, load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [cycleId]);

  return state;
}

import type { Plan } from '../../core/schema';
import { getPlan, onPlanChanged } from '../../data/repo';
import { useLiveQuery } from './useLiveQuery';

export type UsePlan = {
  loading: boolean;
  data: Plan | null;
  error: Error | null;
};

export function usePlan(cycleId: string): UsePlan {
  const { loading, data, error } = useLiveQuery(
    () => getPlan(cycleId),
    (reload) => onPlanChanged(cycleId, reload),
    cycleId,
  );
  return { loading, data: data ?? null, error };
}

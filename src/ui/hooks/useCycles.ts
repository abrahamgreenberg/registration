import type { Cycle } from '../../core/schema';
import { listCycles, onCyclesChanged } from '../../data/repo';
import { useLiveQuery } from './useLiveQuery';

export type UseCycles = {
  loading: boolean;
  data: Cycle[];
  /** Keys of records that failed validation and were skipped. */
  unreadable: string[];
  error: Error | null;
};

export function useCycles(): UseCycles {
  const { loading, data, error } = useLiveQuery(listCycles, onCyclesChanged);
  return {
    loading,
    data: data?.cycles ?? [],
    unreadable: data?.unreadable ?? [],
    error,
  };
}

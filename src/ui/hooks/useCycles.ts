import { useEffect, useState } from 'react';
import type { Cycle } from '../../core/schema';
import { listCycles, onCyclesChanged } from '../../data/repo';

export type UseCycles = {
  loading: boolean;
  data: Cycle[];
  /** Keys of records that failed validation and were skipped. */
  unreadable: string[];
  error: Error | null;
};

export function useCycles(): UseCycles {
  const [state, setState] = useState<UseCycles>({
    loading: true,
    data: [],
    unreadable: [],
    error: null,
  });

  useEffect(() => {
    let active = true;
    let latest = 0;
    const load = () => {
      const request = ++latest;
      listCycles().then(
        ({ cycles, unreadable }) => {
          if (active && request === latest) {
            setState({ loading: false, data: cycles, unreadable, error: null });
          }
        },
        (error: unknown) => {
          if (active && request === latest) {
            setState((s) => ({
              ...s,
              loading: false,
              error: error instanceof Error ? error : new Error(String(error)),
            }));
          }
        },
      );
    };
    load();
    const unsubscribe = onCyclesChanged(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return state;
}

import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

export type LiveQuery<T> = {
  loading: boolean;
  /** The last successful read; undefined until the first one lands. */
  data: T | undefined;
  error: Error | null;
};

/** Anything thrown becomes an Error. */
export function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}

/**
 * Subscribes to storage changes. `match` says whether a change matters; the
 * returned function fits `useLiveQuery`'s `subscribe` argument.
 */
export function onStorageChange(
  match: (changes: Record<string, unknown>, area: string) => boolean,
): (reload: () => void) => () => void {
  return (reload) => {
    const listener = (changes: Record<string, unknown>, area: string) => {
      if (match(changes, area)) reload();
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  };
}

/**
 * Reads something now and again whenever `subscribe` says it changed. Only the
 * newest read may land, and nothing lands after unmount. A failed read keeps
 * the last good data. When `key` changes, the state starts over.
 */
export function useLiveQuery<T>(
  load: () => Promise<T>,
  subscribe: (reload: () => void) => () => void,
  key = '',
): LiveQuery<T> {
  const [state, setState] = useState<LiveQuery<T>>({
    loading: true,
    data: undefined,
    error: null,
  });

  // Always the latest closures, without making them effect dependencies.
  const fns = useRef({ load, subscribe });
  fns.current = { load, subscribe };

  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` restarts the query
  useEffect(() => {
    if (first.current) first.current = false;
    else setState({ loading: true, data: undefined, error: null });

    let alive = true;
    let latest = 0;
    const reload = () => {
      const mine = ++latest;
      fns.current.load().then(
        (data) => {
          if (alive && mine === latest) {
            setState({ loading: false, data, error: null });
          }
        },
        (e: unknown) => {
          if (alive && mine === latest) {
            setState((s) => ({ ...s, loading: false, error: toError(e) }));
          }
        },
      );
    };
    reload();
    const unsubscribe = fns.current.subscribe(reload);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [key]);

  return state;
}

export type LockApi = {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
};

/**
 * Builds withLock on top of a Web Locks implementation. With none (null),
 * calls with the same name wait for each other in this process, and different
 * names never block each other.
 */
export function createWithLock(api: LockApi | null) {
  const tails = new Map<string, Promise<unknown>>();
  return function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
    if (api) return api.request(name, fn);
    const previous = tails.get(name) ?? Promise.resolve();
    const run = previous.then(fn, fn);
    const tail = run.catch(() => undefined);
    tails.set(name, tail);
    void tail.then(() => {
      if (tails.get(name) === tail) tails.delete(name);
    });
    return run;
  };
}

/** Runs fn alone: the browser's own lock when it has one, else a queue. */
export const withLock = createWithLock(
  typeof navigator !== 'undefined' && navigator.locks
    ? (navigator.locks as LockApi)
    : null,
);

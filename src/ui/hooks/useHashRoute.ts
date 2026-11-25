import { useMemo, useSyncExternalStore } from 'react';

export type Route =
  | { name: 'cycles' }
  | { name: 'settings' }
  | { name: 'cycle'; id: string };

/** '#/cycle/abc' -> the editor for abc; anything else -> the cycles list. */
export function parseRoute(hash: string): Route {
  if (/^#\/settings\/?$/.test(hash)) return { name: 'settings' };
  const match = /^#\/cycle\/([^/]+?)\/?$/.exec(hash);
  if (match?.[1]) {
    try {
      return {
        name: 'cycle',
        id: decodeURIComponent(match[1]),
      };
    } catch {
      // malformed percent-escape: fall through to the list
    }
  }
  return { name: 'cycles' };
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** navigate('/'), navigate('/cycle/<encoded id>') or navigate('/settings') */
export function navigate(path: string) {
  window.location.hash = path;
}

export function useHashRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const route = useMemo(() => parseRoute(hash), [hash]);
  return { route, navigate };
}

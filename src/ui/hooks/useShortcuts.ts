import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { type ShortcutRow, shortcutRows } from '../../core/shortcuts';

/**
 * The global shortcuts as Chrome has them now. Chrome keeps them, so they are
 * read again whenever the window is focused again (after changing them).
 */
export function useShortcuts(): ShortcutRow[] | null {
  const [rows, setRows] = useState<ShortcutRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      browser.commands.getAll().then(
        (commands) => {
          if (alive) setRows(shortcutRows(commands));
        },
        () => {
          if (alive) setRows(shortcutRows([]));
        },
      );
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      alive = false;
      window.removeEventListener('focus', load);
    };
  }, []);

  return rows;
}

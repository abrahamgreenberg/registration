import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { backupMetaKey } from '../../data/keys';
import { type BackupMeta, getBackupMeta } from '../../data/repo';

/** When the last backup was saved, kept current as storage changes. */
export function useBackupMeta(): { loading: boolean; meta: BackupMeta } {
  const [state, setState] = useState<{ loading: boolean; meta: BackupMeta }>({
    loading: true,
    meta: { lastExportAt: null },
  });

  useEffect(() => {
    let alive = true;
    let latest = 0;
    const load = () => {
      const mine = ++latest;
      getBackupMeta().then(
        (meta) => {
          if (alive && mine === latest) setState({ loading: false, meta });
        },
        () => {
          if (alive && mine === latest)
            setState((s) => ({ ...s, loading: false }));
        },
      );
    };
    load();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && backupMetaKey() in changes) load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  return state;
}

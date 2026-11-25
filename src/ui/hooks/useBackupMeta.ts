import { backupMetaKey } from '../../data/keys';
import { type BackupMeta, getBackupMeta } from '../../data/repo';
import { onStorageChange, useLiveQuery } from './useLiveQuery';

const NEVER: BackupMeta = { lastExportAt: null };

const subscribe = onStorageChange(
  (changes, area) => area === 'local' && backupMetaKey() in changes,
);

/** When the last backup was saved, kept current as storage changes. */
export function useBackupMeta(): { loading: boolean; meta: BackupMeta } {
  const { loading, data } = useLiveQuery(getBackupMeta, subscribe);
  return { loading, meta: data ?? NEVER };
}

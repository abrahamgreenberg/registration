import { z } from 'zod';
import { SCHEMA_VERSION } from '../core/schema';
import { metaKey } from './keys';

/**
 * Migration n upgrades raw data from schema version n+1 to n+2. Empty while
 * the schema is at version 1.
 */
// biome-ignore lint/suspicious/noExplicitAny: raw stored data has no type yet
export const migrations: Array<(raw: any) => any> = [];

const Meta = z.object({ schemaVersion: z.number().int() });

/** The slice of a storage area that ensureSchema needs. */
export type StorageArea = {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

/**
 * Writes the schema version on first run. Throws if the stored data is from a
 * newer version than this code understands, or if the meta record is unreadable
 * (it is never overwritten).
 */
export async function ensureSchema(storage: StorageArea): Promise<void> {
  const key = metaKey();
  const stored = (await storage.get(key))[key];
  if (stored === undefined) {
    await storage.set({ [key]: { schemaVersion: SCHEMA_VERSION } });
    return;
  }
  const parsed = Meta.safeParse(stored);
  if (!parsed.success) {
    throw new Error(
      `Stored "${key}" record is unreadable, so the data version is unknown. Nothing was changed.`,
    );
  }
  const found = parsed.data.schemaVersion;
  if (found > SCHEMA_VERSION) {
    throw new Error(
      `Stored data is schema version ${found}, but this version of Registration Copilot only understands up to ${SCHEMA_VERSION}. Update the extension.`,
    );
  }
  if (found < SCHEMA_VERSION) {
    throw new Error(
      `Stored data is schema version ${found} and no migration to ${SCHEMA_VERSION} exists.`,
    );
  }
}

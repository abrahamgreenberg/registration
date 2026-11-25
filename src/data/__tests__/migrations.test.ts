import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { metaKey } from '../keys';
import { ensureSchema, migrations } from '../migrations';

beforeEach(() => {
  fakeBrowser.reset();
});

const meta = async () =>
  (await browser.storage.local.get(metaKey()))[metaKey()];

describe('ensureSchema', () => {
  it('writes the schema version on first run', async () => {
    await ensureSchema(browser.storage.local);
    expect(await meta()).toEqual({ schemaVersion: 1 });
  });

  it('accepts the current version', async () => {
    await browser.storage.local.set({ [metaKey()]: { schemaVersion: 1 } });
    await expect(ensureSchema(browser.storage.local)).resolves.toBeUndefined();
  });

  it('throws on a newer stored version and leaves it alone', async () => {
    await browser.storage.local.set({ [metaKey()]: { schemaVersion: 99 } });
    await expect(ensureSchema(browser.storage.local)).rejects.toThrow(
      /version 99/,
    );
    expect(await meta()).toEqual({ schemaVersion: 99 });
  });

  it('throws on an unreadable meta record without overwriting it', async () => {
    await browser.storage.local.set({ [metaKey()]: 'junk' });
    await expect(ensureSchema(browser.storage.local)).rejects.toThrow(
      /unreadable/,
    );
    expect(await meta()).toBe('junk');
  });

  it('has no migrations yet', () => {
    expect(migrations).toEqual([]);
  });
});

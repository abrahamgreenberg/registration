import { describe, expect, it } from 'vitest';
import { type ClipboardDeps, createCopyText } from '../clipboard';

function fakes(over: Partial<ClipboardDeps> = {}) {
  const calls = {
    written: [] as string[],
    created: 0,
    sent: [] as unknown[],
    checks: 0,
  };
  let exists = false;
  const deps: ClipboardDeps = {
    writeText: async (text) => {
      calls.written.push(text);
    },
    hasOffscreen: async () => {
      calls.checks++;
      return exists;
    },
    createOffscreen: async () => {
      calls.created++;
      await Promise.resolve();
      exists = true;
    },
    sendToOffscreen: async (message) => {
      calls.sent.push(message);
      return { ok: true };
    },
    delay: async () => {},
    ...over,
  };
  return { deps, calls };
}

describe('copyText', () => {
  it('uses the service worker clipboard and never touches the offscreen page', async () => {
    const { deps, calls } = fakes();
    expect(await createCopyText(deps)('12345')).toBe(true);
    expect(calls.written).toEqual(['12345']);
    expect(calls.checks).toBe(0);
    expect(calls.created).toBe(0);
    expect(calls.sent).toEqual([]);
  });

  it('falls back to the offscreen page when the direct route throws', async () => {
    const { deps, calls } = fakes({
      writeText: async () => {
        throw new Error('Document is not focused');
      },
    });
    expect(await createCopyText(deps)('12345')).toBe(true);
    expect(calls.created).toBe(1);
    expect(calls.sent).toEqual([
      { target: 'offscreen', type: 'copy', text: '12345' },
    ]);
  });

  it('falls back when there is no navigator.clipboard at all', async () => {
    const { deps, calls } = fakes({ writeText: null });
    expect(await createCopyText(deps)('12345')).toBe(true);
    expect(calls.sent).toHaveLength(1);
  });

  it('reuses an offscreen page that already exists', async () => {
    const { deps, calls } = fakes({
      writeText: null,
      hasOffscreen: async () => true,
    });
    await createCopyText(deps)('12345');
    expect(calls.created).toBe(0);
    expect(calls.sent).toHaveLength(1);
  });

  it('returns false, without throwing, when both routes fail', async () => {
    const { deps } = fakes({
      writeText: async () => {
        throw new Error('no');
      },
      sendToOffscreen: async () => ({ ok: false }),
    });
    expect(await createCopyText(deps)('12345')).toBe(false);
  });

  it('returns false when the offscreen page cannot be created or reached', async () => {
    const noCreate = fakes({
      writeText: null,
      createOffscreen: async () => {
        throw new Error('Only a single offscreen document may be created');
      },
    });
    expect(await createCopyText(noCreate.deps)('1')).toBe(false);

    const noListener = fakes({
      writeText: null,
      sendToOffscreen: async () => {
        throw new Error('Could not establish connection');
      },
    });
    expect(await createCopyText(noListener.deps)('1')).toBe(false);
    expect(noListener.calls.created).toBe(1);
  });

  it('retries while the offscreen page is still starting', async () => {
    let tries = 0;
    const { deps, calls } = fakes({
      writeText: null,
      sendToOffscreen: async () => {
        tries++;
        if (tries < 3) throw new Error('Receiving end does not exist');
        return { ok: true };
      },
    });
    expect(await createCopyText(deps)('12345')).toBe(true);
    expect(calls.created).toBe(1);
    expect(tries).toBe(3);
  });

  it('creates only one offscreen document for simultaneous copies', async () => {
    const { deps, calls } = fakes({ writeText: null });
    const copy = createCopyText(deps);
    const results = await Promise.all([
      copy('11111'),
      copy('22222'),
      copy('33333'),
    ]);
    expect(results).toEqual([true, true, true]);
    expect(calls.created).toBe(1);
    expect(calls.sent).toHaveLength(3);
  });

  it('copies exactly the text it is given', async () => {
    const { deps, calls } = fakes();
    await createCopyText(deps)('54321');
    expect(calls.written).toEqual(['54321']);
  });
});

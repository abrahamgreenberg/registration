import { describe, expect, it } from 'vitest';
import { createWithLock, withLock } from '../lock';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('createWithLock (in-process queue)', () => {
  it('never overlaps two calls on one name, and keeps their order', async () => {
    const withLockQ = createWithLock(null);
    let running = 0;
    let peak = 0;
    const order: number[] = [];
    const job = (n: number, ms: number) =>
      withLockQ('run', async () => {
        running++;
        peak = Math.max(peak, running);
        await sleep(ms);
        order.push(n);
        running--;
        return n;
      });
    const out = await Promise.all([job(1, 20), job(2, 1), job(3, 5)]);
    expect(out).toEqual([1, 2, 3]);
    expect(order).toEqual([1, 2, 3]);
    expect(peak).toBe(1);
  });

  it('does not block different names', async () => {
    const withLockQ = createWithLock(null);
    const events: string[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const slow = withLockQ('a', async () => {
      events.push('a start');
      await gate;
      events.push('a end');
    });
    await withLockQ('b', async () => {
      events.push('b ran');
    });
    release();
    await slow;
    expect(events).toEqual(['a start', 'b ran', 'a end']);
  });

  it('keeps going after a call throws, and passes the error on', async () => {
    const withLockQ = createWithLock(null);
    await expect(
      withLockQ('x', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(withLockQ('x', async () => 'fine')).resolves.toBe('fine');
  });
});

describe('createWithLock (browser locks)', () => {
  it('hands the work to the lock manager it is given', async () => {
    const seen: string[] = [];
    const api = {
      request: async <T>(name: string, cb: () => Promise<T>) => {
        seen.push(name);
        return cb();
      },
    };
    expect(await createWithLock(api)('run', async () => 7)).toBe(7);
    expect(seen).toEqual(['run']);
  });
});

describe('withLock', () => {
  it('runs a function and serializes calls', async () => {
    let running = 0;
    let peak = 0;
    const job = () =>
      withLock('smoke', async () => {
        running++;
        peak = Math.max(peak, running);
        await sleep(2);
        running--;
      });
    await Promise.all([job(), job(), job()]);
    expect(peak).toBe(1);
  });
});

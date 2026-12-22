import { describe, expect, it, vi } from 'vitest';
import { onInstalled } from '../onboarding';

const deps = () => {
  const calls: string[] = [];
  return {
    calls,
    start: vi.fn(async () => {
      calls.push('start');
    }),
    openOptions: vi.fn(async () => {
      calls.push('open');
    }),
  };
};

describe('onInstalled', () => {
  it('starts the tour, then opens the planner, on a fresh install', async () => {
    const d = deps();
    await onInstalled({ reason: 'install' }, d);
    expect(d.calls).toEqual(['start', 'open']);
  });

  it.each(['update', 'chrome_update', 'shared_module_update'])(
    'does nothing on %s',
    async (reason) => {
      const d = deps();
      await onInstalled({ reason }, d);
      expect(d.calls).toEqual([]);
    },
  );
});

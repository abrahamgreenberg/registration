import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkPlan } from '../../core/__tests__/helpers';
import { applyOutcome, createRun } from '../../core/run';
import type { Run } from '../../core/runSchema';
import {
  BADGE_COLORS,
  COPY_FAILED_TITLE,
  createBadgeEffects,
} from '../effects';

const run = (): Run =>
  createRun(
    mkPlan([
      { id: 'a', code: 'CS 101', crn: '12345' },
      { id: 'b', code: 'CS 102', crn: '23456' },
    ]),
    'cyc',
    0,
  );

function setup(initial: Run | null = run()) {
  const badge = { text: '', color: '', title: '' };
  const writes: string[] = [];
  let current: Run | null = initial;
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const api = createBadgeEffects({
    action: {
      setBadgeText: async ({ text }) => {
        badge.text = text;
        writes.push(`text ${text}`);
      },
      setBadgeBackgroundColor: async ({ color }) => {
        badge.color = color;
      },
      setTitle: async ({ title }) => {
        badge.title = title;
      },
    },
    copy: async () => true,
    loadActiveRun: async () => ({ run: current, dry: false }),
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
  });
  return {
    api,
    badge,
    writes,
    timers,
    setRun: (r: Run | null) => {
      current = r;
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('setBadge', () => {
  it('writes text, color and title together for a running run', async () => {
    const s = setup();
    await s.api.effects.setBadge(run());
    expect(s.badge).toEqual({
      text: '1',
      color: BADGE_COLORS.running,
      title: 'Registration Copilot: next is CS 101 · 12345',
    });
  });

  it('uses teal for a finished run and grey with no text for none', async () => {
    const s = setup();
    let done = run();
    done = applyOutcome(done, { outcome: 'X' }, 5000).run;
    done = applyOutcome(done, { outcome: 'X' }, 6000).run;
    await s.api.effects.setBadge(done);
    expect(s.badge).toMatchObject({ text: '✓', color: BADGE_COLORS.done });
    await s.api.effects.setBadge(null);
    expect(s.badge).toMatchObject({ text: '', color: BADGE_COLORS.idle });
  });

  it('the colors are blue, teal, grey and amber (dry run) from the tokens', () => {
    expect(BADGE_COLORS).toEqual({
      running: '#2456d1',
      done: '#0b6b5d',
      idle: '#454852',
      dry: '#9a4400',
    });
  });
});

describe('flashes', () => {
  it('shows the outcome letter for 1200 ms, then the normal badge', async () => {
    const s = setup();
    await s.api.flashOutcome('R');
    expect(s.badge.text).toBe('R');
    expect(s.timers.map((t) => t.ms)).toEqual([1200]);
    s.timers[0]?.fn();
    await vi.waitFor(() => expect(s.badge.text).toBe('1'));
    expect(s.badge.title).toContain('CS 101');
  });

  it('shows a red "!" for 3000 ms with the copy-failed title', async () => {
    const s = setup();
    await s.api.flashCopyFailed();
    expect(s.badge).toEqual({
      text: '!',
      color: '#b42318',
      title: COPY_FAILED_TITLE,
    });
    expect(s.badge.title).toBe(
      'Could not copy. Open the panel and use the Copy button.',
    );
    expect(s.timers.map((t) => t.ms)).toEqual([3000]);
  });

  it('shows a dash for 1200 ms when there is no run', async () => {
    const s = setup(null);
    await s.api.flashNoRun();
    expect(s.badge.text).toBe('—');
    expect(s.timers.map((t) => t.ms)).toEqual([1200]);
    s.timers[0]?.fn();
    await vi.waitFor(() => expect(s.badge.text).toBe(''));
  });

  it('an older flash does not clear a newer one', async () => {
    const s = setup();
    await s.api.flashOutcome('R');
    await s.api.flashCopyFailed();
    s.timers[0]?.fn(); // the first flash's timer fires late
    await Promise.resolve();
    expect(s.badge.text).toBe('!');
    s.timers[1]?.fn();
    await vi.waitFor(() => expect(s.badge.text).toBe('1'));
  });

  it('a later setBadge fully rewrites a flash that never ended', async () => {
    const s = setup();
    await s.api.flashOutcome('W'); // the worker "stops" before the timer
    await s.api.effects.setBadge(run());
    expect(s.badge).toMatchObject({
      text: '1',
      color: BADGE_COLORS.running,
      title: 'Registration Copilot: next is CS 101 · 12345',
    });
  });
});

describe('refresh', () => {
  it('rewrites the badge from the stored run', async () => {
    const s = setup(null);
    await s.api.refresh();
    expect(s.badge.text).toBe('');
    s.setRun(run());
    await s.api.refresh();
    expect(s.badge.text).toBe('1');
  });
});

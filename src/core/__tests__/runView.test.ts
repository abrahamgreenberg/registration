import { describe, expect, it } from 'vitest';
import {
  otherRunFor,
  type RunInfo,
  runButtonFor,
  runChipFor,
} from '../runView';

const NOW = new Date(2026, 10, 24, 12, 0).getTime();
const running: RunInfo = {
  status: 'running',
  startedAt: new Date(2026, 10, 24, 6, 58).getTime(),
  endedAt: null,
  unreadable: false,
};
const finished: RunInfo = {
  status: 'finished',
  startedAt: new Date(2026, 10, 24, 6, 58).getTime(),
  endedAt: new Date(2026, 10, 24, 7, 30).getTime(),
  unreadable: false,
};
const ended: RunInfo = { ...finished, status: 'ended' };

describe('runChipFor', () => {
  it('is null with no run', () => {
    expect(runChipFor(undefined, NOW)).toBeNull();
  });
  it('says "Run in progress" in blue while running', () => {
    expect(runChipFor(running, NOW)).toEqual({
      label: 'Run in progress',
      tone: 'blue',
    });
  });
  it('says "Ran Nov 24" in grey once finished or ended', () => {
    expect(runChipFor(finished, NOW)).toEqual({
      label: 'Ran Nov 24',
      tone: 'grey',
    });
    expect(runChipFor(ended, NOW)).toEqual({
      label: 'Ran Nov 24',
      tone: 'grey',
    });
  });
  it('uses the local date of endedAt, not the UTC date', () => {
    // 11:30 PM local on Nov 24 is Nov 25 in UTC for any zone west of UTC.
    const late = {
      ...finished,
      endedAt: new Date(2026, 10, 24, 23, 30).getTime(),
    };
    expect(runChipFor(late, NOW)?.label).toBe('Ran Nov 24');
  });
  it('adds the year when the run was in another year', () => {
    const old = { ...finished, endedAt: new Date(2025, 11, 3, 9, 0).getTime() };
    expect(runChipFor(old, NOW)?.label).toBe('Ran Dec 3, 2025');
  });
  it('flags an unreadable run', () => {
    const bad: RunInfo = {
      status: 'ended',
      startedAt: 0,
      endedAt: null,
      unreadable: true,
    };
    expect(runChipFor(bad, NOW)).toEqual({
      label: 'Run unreadable',
      tone: 'grey',
    });
  });
});

describe('runButtonFor', () => {
  const other = (running: boolean) => ({ name: 'Spring', running });
  const NOT_READY = 'Not ready yet: 2 steps left on the checklist';

  it('no attempts: Start is disabled with a reason', () => {
    expect(runButtonFor(undefined, 0, null, 'me')).toEqual({
      label: 'Start run',
      enabled: false,
      reason: 'Add at least one course first',
      needsRestartConfirm: false,
      startOver: null,
    });
  });

  it('a cycle that is not ready cannot start a run, and says why', () => {
    expect(
      runButtonFor(undefined, 3, null, 'me', undefined, NOT_READY),
    ).toEqual({
      label: 'Start run',
      enabled: false,
      reason: NOT_READY,
      needsRestartConfirm: false,
      startOver: null,
    });
  });

  it('another cycle running does not block Start (runs are independent)', () => {
    expect(runButtonFor(undefined, 3, 'them', 'me', other(true))).toMatchObject(
      { label: 'Start run', enabled: true },
    );
    expect(
      runButtonFor(undefined, 3, 'them', 'me', other(false)),
    ).toMatchObject({ label: 'Start run', enabled: true });
  });

  it('nothing else going on: Start run', () => {
    expect(runButtonFor(undefined, 3, null, 'me')).toEqual({
      label: 'Start run',
      enabled: true,
      needsRestartConfirm: false,
      startOver: null,
    });
  });

  it('this cycle running: Resume, even if the plan is not ready or is empty', () => {
    expect(runButtonFor(running, 3, 'me', 'me')).toEqual({
      label: 'Resume run',
      enabled: true,
      needsRestartConfirm: true,
      startOver: { enabled: true },
    });
    expect(
      runButtonFor(running, 3, 'me', 'me', undefined, NOT_READY),
    ).toMatchObject({
      label: 'Resume run',
      enabled: true,
      startOver: { enabled: false, reason: NOT_READY },
    });
    expect(runButtonFor(running, 0, 'me', 'me')).toMatchObject({
      label: 'Resume run',
      enabled: true,
      startOver: { enabled: false, reason: 'Add at least one course first' },
    });
  });

  it('finished or ended here: View last run, with a confirmed Start over', () => {
    for (const info of [finished, ended]) {
      expect(runButtonFor(info, 3, 'me', 'me')).toEqual({
        label: 'View last run',
        enabled: true,
        needsRestartConfirm: true,
        startOver: { enabled: true },
      });
    }
  });

  it('Start over needs courses and a ready cycle, but not a free panel', () => {
    expect(runButtonFor(finished, 0, 'me', 'me').startOver).toEqual({
      enabled: false,
      reason: 'Add at least one course first',
    });
    expect(
      runButtonFor(finished, 3, 'me', 'me', undefined, NOT_READY).startOver,
    ).toEqual({ enabled: false, reason: NOT_READY });
    expect(
      runButtonFor(finished, 3, 'them', 'me', other(true)).startOver,
    ).toEqual({ enabled: true });
  });

  it('cannot view a last run while the panel follows another cycle', () => {
    expect(runButtonFor(finished, 3, 'them', 'me', other(true))).toMatchObject({
      label: 'View last run',
      enabled: false,
      reason: 'The panel is following the run for Spring',
    });
    expect(runButtonFor(finished, 3, 'them', 'me', other(false))).toMatchObject(
      {
        label: 'View last run',
        enabled: false,
        reason: 'The panel is showing the last run for Spring',
      },
    );
  });

  it('an unreadable run cannot be viewed or restarted from here', () => {
    const bad: RunInfo = {
      status: 'ended',
      startedAt: 0,
      endedAt: null,
      unreadable: true,
    };
    expect(runButtonFor(bad, 3, null, 'me')).toEqual({
      label: 'View last run',
      enabled: false,
      reason: 'This run could not be read',
      needsRestartConfirm: false,
      startOver: null,
    });
  });
});

describe('otherRunFor', () => {
  const runs = { a: running, b: finished };
  const names = { a: 'Fall', b: 'Spring' };
  it('is undefined when nothing, or this cycle, is active', () => {
    expect(otherRunFor(null, 'a', runs, names)).toBeUndefined();
    expect(otherRunFor('a', 'a', runs, names)).toBeUndefined();
  });
  it('names the other cycle and says whether it is running', () => {
    expect(otherRunFor('a', 'b', runs, names)).toEqual({
      name: 'Fall',
      running: true,
    });
    expect(otherRunFor('b', 'a', runs, names)).toEqual({
      name: 'Spring',
      running: false,
    });
  });
  it('falls back when the other cycle has no name', () => {
    expect(otherRunFor('zzz', 'a', runs, names)).toEqual({
      name: 'another cycle',
      running: false,
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  type RunInfo,
  type RunStatus,
  runButtonFor,
  runChipFor,
} from '../runView';

const NOW = new Date(2026, 10, 24, 12, 0).getTime();
const started = new Date(2026, 10, 24, 6, 58).getTime();

const status = (
  run: RunInfo | null,
  lastRan: Record<string, number> = {},
  unreadable = false,
): RunStatus => ({ run, unreadable, lastRan });
const running = (cycleId: string): RunInfo => ({
  cycleId,
  status: 'running',
  startedAt: started,
});
const finished = (cycleId: string): RunInfo => ({
  cycleId,
  status: 'finished',
  startedAt: started,
});

const NONE = status(null);
const names = { me: 'Fall', them: 'Spring' };
const NOT_READY = 'Not ready yet: 2 steps left on the checklist';

describe('runChipFor', () => {
  it('is null for a cycle that never ran', () => {
    expect(runChipFor(NONE, 'me', NOW)).toBeNull();
    expect(runChipFor(status(running('them')), 'me', NOW)).toBeNull();
  });
  it('says "Run in progress" in blue for the cycle that has the run going', () => {
    expect(runChipFor(status(running('me')), 'me', NOW)).toEqual({
      label: 'Run in progress',
      tone: 'blue',
    });
  });
  it('says "Ran Nov 24" in grey from the last-ran stamp', () => {
    expect(runChipFor(status(null, { me: started }), 'me', NOW)).toEqual({
      label: 'Ran Nov 24',
      tone: 'grey',
    });
    // A finished run still on the panel is just a run that happened.
    expect(
      runChipFor(status(finished('me'), { me: started }), 'me', NOW),
    ).toEqual({ label: 'Ran Nov 24', tone: 'grey' });
  });
  it('uses the local date, not the UTC date', () => {
    // 11:30 PM local on Nov 24 is Nov 25 in UTC for any zone west of UTC.
    const late = new Date(2026, 10, 24, 23, 30).getTime();
    expect(runChipFor(status(null, { me: late }), 'me', NOW)?.label).toBe(
      'Ran Nov 24',
    );
  });
  it('adds the year when the run was in another year', () => {
    const old = new Date(2025, 11, 3, 9, 0).getTime();
    expect(runChipFor(status(null, { me: old }), 'me', NOW)?.label).toBe(
      'Ran Dec 3, 2025',
    );
  });
  it('shows the stamp of each cycle separately', () => {
    const s = status(running('them'), { me: started, them: started });
    expect(runChipFor(s, 'me', NOW)?.label).toBe('Ran Nov 24');
    expect(runChipFor(s, 'them', NOW)?.label).toBe('Run in progress');
  });
});

describe('runButtonFor', () => {
  it('no attempts: Start is disabled with a reason', () => {
    expect(runButtonFor(NONE, 0, 'me', names)).toEqual({
      label: 'Start run',
      enabled: false,
      reason: 'Add at least one course first',
      replaces: null,
      startOver: null,
    });
  });

  it('a cycle that is not ready cannot start a run, and says why', () => {
    expect(runButtonFor(NONE, 3, 'me', names, NOT_READY)).toEqual({
      label: 'Start run',
      enabled: false,
      reason: NOT_READY,
      replaces: null,
      startOver: null,
    });
  });

  it('nothing going on: Start run, nothing to replace', () => {
    expect(runButtonFor(NONE, 3, 'me', names)).toEqual({
      label: 'Start run',
      enabled: true,
      replaces: null,
      startOver: null,
    });
  });

  it('another cycle running: Start is allowed but must confirm the loss', () => {
    expect(runButtonFor(status(running('them')), 3, 'me', names)).toEqual({
      label: 'Start run',
      enabled: true,
      replaces: 'The run in progress for Spring will be lost.',
      startOver: null,
    });
    expect(runButtonFor(status(running('gone')), 3, 'me', names).replaces).toBe(
      'The run in progress for another cycle will be lost.',
    );
  });

  it('another cycle’s finished run is replaced without asking', () => {
    expect(
      runButtonFor(status(finished('them')), 3, 'me', names),
    ).toMatchObject({ label: 'Start run', enabled: true, replaces: null });
  });

  it('this cycle running: Resume, even if the plan is not ready or is empty', () => {
    expect(runButtonFor(status(running('me')), 3, 'me', names)).toEqual({
      label: 'Resume run',
      enabled: true,
      replaces: null,
      startOver: { enabled: true },
    });
    expect(
      runButtonFor(status(running('me')), 3, 'me', names, NOT_READY),
    ).toMatchObject({
      label: 'Resume run',
      enabled: true,
      startOver: { enabled: false, reason: NOT_READY },
    });
    expect(runButtonFor(status(running('me')), 0, 'me', names)).toMatchObject({
      label: 'Resume run',
      enabled: true,
      startOver: { enabled: false, reason: 'Add at least one course first' },
    });
  });

  it('finished here: View last run, with a confirmed Start over', () => {
    expect(runButtonFor(status(finished('me')), 3, 'me', names)).toEqual({
      label: 'View last run',
      enabled: true,
      replaces: null,
      startOver: { enabled: true },
    });
  });

  it('Start over needs courses and a ready cycle', () => {
    expect(
      runButtonFor(status(finished('me')), 0, 'me', names).startOver,
    ).toEqual({ enabled: false, reason: 'Add at least one course first' });
    expect(
      runButtonFor(status(finished('me')), 3, 'me', names, NOT_READY).startOver,
    ).toEqual({ enabled: false, reason: NOT_READY });
  });

  it('an unreadable run is replaced only after confirming', () => {
    expect(runButtonFor(status(null, {}, true), 3, 'me', names)).toEqual({
      label: 'Start run',
      enabled: true,
      replaces:
        'The saved run could not be read. Starting this run replaces it.',
      startOver: null,
    });
  });
});

import { describe, expect, it } from 'vitest';
import { at, mkPlan } from '../../core/__tests__/helpers';
import { initialState, replay } from '../../core/engine';
import { applyOutcome, createRun, summarizeRun } from '../../core/run';
import type { Run } from '../../core/runSchema';
import type { ActionResult } from '../../messaging/protocol';
import {
  announceApply,
  announceChange,
  friendlyMessage,
  frozenText,
  joinNames,
  noticeFor,
  outcomeLines,
  queueRows,
  remainingText,
  summarySections,
} from '../runView';

const plan = () =>
  mkPlan(
    [
      { id: 'a', code: 'CS 101', crn: '12345', groupId: 'g' },
      { id: 'b', code: 'CS 102', crn: '23456', groupId: 'g' },
      { id: 'c', code: 'CS 103', crn: '34567', groupId: 'g' },
      { id: 'd', code: 'PHYS 120', crn: '45678', onFull: 'retryOnce' },
    ],
    [{ id: 'g', name: 'Gen Ed', need: 1 }],
  );

const result = (over: Partial<ActionResult>): ActionResult => ({
  ok: true,
  code: 'applied',
  message: '',
  run: null,
  ...over,
});

describe('joinNames', () => {
  it('joins with commas and "and"', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A and B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
});

describe('remainingText', () => {
  it('counts open attempts out of all of them', () => {
    const p = plan();
    expect(remainingText(p, initialState(p))).toBe('4 of 4 left');
    const mid = replay(p, [{ attemptId: 'a', outcome: 'X' }]);
    expect(remainingText(p, mid)).toBe('3 of 4 left');
  });

  it('counts dropped attempts as done', () => {
    const p = plan();
    const after = replay(p, [{ attemptId: 'a', outcome: 'R' }]);
    expect(remainingText(p, after)).toBe('1 of 4 left');
  });

  it('says all are done when the run is finished', () => {
    const p = plan();
    const done = replay(
      p,
      p.attempts.map((a) => ({ attemptId: a.id, outcome: 'X' as const })),
    );
    expect(remainingText(p, done)).toBe('All 4 done');
  });
});

describe('outcomeLines', () => {
  it('says what registering drops, from where the run is now', () => {
    const p = plan();
    const start = outcomeLines(p, initialState(p), at(p, 0));
    expect(start.R).toBe(
      'Registered: drops CS 102 · 23456 and CS 103 · 34567.',
    );
    // Once CS 102 is out of the way, it is not offered as a drop any more.
    const later = replay(p, [{ attemptId: 'b', outcome: 'X' }]);
    const next = outcomeLines(p, later, at(p, 0));
    expect(next.R).toBe('Registered: drops CS 103 · 34567.');
  });

  it('describes a solo course and the retry rule', () => {
    const p = plan();
    const lines = outcomeLines(p, initialState(p), at(p, 3));
    expect(lines).toEqual({
      R: 'Registered: nothing else is dropped.',
      W: 'Waitlisted: nothing else changes.',
      F: 'Full: tried once more after the rest.',
      X: 'Skip: moves on and is not offered again.',
    });
    const retried = replay(p, [{ attemptId: 'd', outcome: 'F' }]);
    expect(outcomeLines(p, retried, at(p, 3)).F).toBe(
      'Full: moves on to the next course.',
    );
  });

  it('describes keep and secure waitlists in a group', () => {
    const p = plan();
    const secure = {
      ...p,
      attempts: p.attempts.map((a) =>
        a.id === 'a' ? { ...a, onWaitlisted: 'secure' as const } : a,
      ),
    };
    expect(outcomeLines(p, initialState(p), at(p, 0)).W).toBe(
      'Waitlisted: keeps trying the others in Gen Ed.',
    );
    expect(outcomeLines(secure, initialState(secure), at(secure, 0)).W).toBe(
      'Waitlisted: counts as held, so CS 102 · 23456 and CS 103 · 34567 are dropped.',
    );
  });

  it('counts toward a need above 1 instead of listing drops', () => {
    const p = { ...plan(), groups: [{ id: 'g', name: 'Gen Ed', need: 2 }] };
    expect(outcomeLines(p, initialState(p), at(p, 0)).R).toBe(
      'Registered: counts 1 of 2 for Gen Ed.',
    );
    const one = replay(p, [{ attemptId: 'a', outcome: 'R' }]);
    expect(outcomeLines(p, one, at(p, 1)).R).toBe(
      'Registered: drops CS 103 · 34567.',
    );
  });
});

describe('noticeFor', () => {
  it('has no message for a repeated press or a clean success', () => {
    expect(
      noticeFor(
        result({ ok: false, code: 'ignored_duplicate', message: 'x' }),
        null,
      ),
    ).toBeNull();
    expect(noticeFor(result({}), '12345')).toBeNull();
  });

  it('uses the stale message from the service worker', () => {
    expect(
      noticeFor(
        result({
          ok: false,
          code: 'stale',
          message: 'The next course changed. Check the panel.',
        }),
        null,
      ),
    ).toBe('The next course changed. Check the panel.');
  });

  it('tells the user which CRN to copy by hand when copying failed', () => {
    expect(noticeFor(result({ copied: false }), '12345')).toBe(
      'Could not copy. Copy this CRN by hand: 12345',
    );
    expect(noticeFor(result({ copied: false }), null)).toBe('Could not copy.');
  });

  it('shows other failures as they are', () => {
    expect(
      noticeFor(
        result({ ok: false, code: 'finished', message: 'This run has ended.' }),
        null,
      ),
    ).toBe('This run has ended.');
  });
});

describe('friendlyMessage', () => {
  const failed = (code: ActionResult['code'], message: string) =>
    result({ ok: false, code, message });

  it("keeps the service worker's plain messages", () => {
    expect(
      friendlyMessage(
        failed('stale', 'The next course changed. Check the panel.'),
      ),
    ).toBe('The next course changed. Check the panel.');
    expect(
      friendlyMessage(failed('empty_plan', 'Add courses to this cycle first.')),
    ).toBe('Add courses to this cycle first.');
    expect(
      friendlyMessage(
        failed(
          'not_ready',
          'Finish this cycle’s checklist before starting a run.',
        ),
      ),
    ).toContain('checklist');
  });

  it('replaces anything with internal detail', () => {
    const unreadable = friendlyMessage(
      failed(
        'run_unreadable',
        'The stored record "run:abc" is unreadable (Invalid input: expected array). It was not changed.',
      ),
    );
    expect(unreadable).toBe(
      'This run could not be read. Your plan is untouched.',
    );
    expect(
      friendlyMessage(
        failed('rejected', 'The engine rejected the event (not_actionable).'),
      ),
    ).toBe("That outcome couldn't be recorded. Check the panel.");
    const generic = friendlyMessage(
      failed(
        'error',
        'Something went wrong: ZodError: [ { "code": "invalid_type" } ] at Object.parse (stack)',
      ),
    );
    expect(generic).toBe(
      'Something went wrong. Try again, or reload the extension from chrome://extensions.',
    );
    for (const text of [unreadable, generic]) {
      expect(text).not.toMatch(/zod|stack|invalid_type|run:abc|\bat \w+\./i);
    }
  });

  it('is what noticeFor shows for a failure', () => {
    expect(noticeFor(failed('error', 'boom: stack trace'), null)).toBe(
      friendlyMessage(failed('error', '')),
    );
  });
});

describe('announceApply', () => {
  it('reads like the example in the brief', () => {
    expect(
      announceApply({
        outcome: 'R',
        label: 'CS 101 · 12345',
        dropped: ['CS 102 · 23456', 'CS 103 · 34567'],
        next: { label: 'PHYS 120', crn: '45678' },
        copied: true,
      }),
    ).toBe(
      'Registered CS 101 · 12345. Dropped CS 102 · 23456 and CS 103 · 34567. Next up: PHYS 120, 45678. Copied.',
    );
  });

  it('reports a finished run and a failed copy', () => {
    expect(
      announceApply({
        outcome: 'X',
        label: 'A',
        dropped: [],
        next: null,
        copied: undefined,
      }),
    ).toBe('Skipped A. Run finished.');
    expect(
      announceApply({
        outcome: 'W',
        label: 'A',
        dropped: [],
        next: { label: 'B', crn: '1' },
        copied: false,
      }),
    ).toBe('Waitlisted A. Next up: B, 1. Could not copy.');
  });
});

describe('announceChange', () => {
  const fresh = (): Run => createRun(plan(), 'cyc', 0);

  it('describes an outcome made elsewhere, including what it dropped', () => {
    const before = fresh();
    const after = applyOutcome(before, { outcome: 'R' }, 5000).run;
    expect(announceChange(before, after)).toBe(
      'Registered CS 101 · 12345. Dropped CS 102 · 23456 and CS 103 · 34567. Next up: PHYS 120 · 45678, 45678.',
    );
  });

  it('describes an undo and a finished run', () => {
    const one = applyOutcome(fresh(), { outcome: 'R' }, 5000).run;
    expect(announceChange(one, fresh())).toBe(
      'Undid the last outcome. Next up: CS 101 · 12345, 12345.',
    );
    const done = applyOutcome(one, { outcome: 'X' }, 6000).run;
    expect(announceChange(one, done)).toBe(
      'Skipped PHYS 120 · 45678. Run finished.',
    );
  });

  it('says nothing when the steps did not change', () => {
    const run = fresh();
    expect(announceChange(run, { ...run, autoCopy: false })).toBeNull();
  });
});

describe('queueRows', () => {
  const scenario = () => {
    // Core: a (waitlist keep) then c registers, dropping a (its waitlist is
    // flagged) and b. d retries once.
    let run = createRun(
      mkPlan(
        [
          { id: 'a', code: 'A', crn: '10001', groupId: 'g' },
          { id: 'b', code: 'B', crn: '10002', groupId: 'g' },
          { id: 'c', code: 'C', crn: '10003', groupId: 'g' },
          { id: 'd', code: 'D', crn: '10004', onFull: 'retryOnce' },
          { id: 'e', code: 'E', crn: '10005' },
        ],
        [{ id: 'g', name: 'Core' }],
      ),
      'cyc',
      0,
    );
    let t = 10_000;
    const step = (outcome: 'R' | 'W' | 'F' | 'X', attemptId?: string) => {
      t += 1000;
      run = applyOutcome(run, { outcome, expectedAttemptId: attemptId }, t).run;
    };
    return {
      get run() {
        return run;
      },
      step,
    };
  };

  it('starts with the first attempt as next and the rest open', () => {
    const p = plan();
    const run = createRun(p, 'c', 0);
    const rows = queueRows(run, initialState(p));
    expect(rows.map((r) => [r.rank, r.kind, r.statusText])).toEqual([
      [1, 'next', 'Next'],
      [2, 'open', 'Open'],
      [3, 'open', 'Open'],
      [4, 'open', 'Open'],
    ]);
    expect(rows[0]?.label).toBe('CS 101 · 12345');
  });

  it('shows every status, who dropped what, and the waitlist to release', () => {
    const s = scenario();
    s.step('W'); // a waitlisted
    s.step('R'); // b registered: drops c, and a (waitlisted) is dropped
    s.step('F'); // d full once: second try pending
    const rows = queueRows(s.run, replay(s.run.plan, s.run.events));
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.a).toMatchObject({
      kind: 'retired',
      statusText: 'Dropped',
      droppedBy: 'dropped by B · 10002',
      release: true,
    });
    expect(by.b).toMatchObject({ kind: 'registered', release: false });
    expect(by.c).toMatchObject({ kind: 'retired', release: false });
    expect(by.d).toMatchObject({ kind: 'open', secondTry: true });
    expect(by.e).toMatchObject({ kind: 'next', secondTry: false });
  });

  it('still says "second try later" when the retry is the next course', () => {
    const s = scenario();
    s.step('X'); // a
    s.step('X'); // b
    s.step('X'); // c
    s.step('F'); // d full once
    s.step('X'); // e
    const rows = queueRows(s.run, replay(s.run.plan, s.run.events));
    expect(rows.find((r) => r.id === 'd')).toMatchObject({
      kind: 'next',
      secondTry: true,
    });
  });

  it('marks full and skipped attempts', () => {
    const s = scenario();
    s.step('F'); // a full
    s.step('X'); // b skipped
    const rows = queueRows(s.run, replay(s.run.plan, s.run.events));
    expect(rows[0]).toMatchObject({ kind: 'full', statusText: 'Full' });
    expect(rows[1]).toMatchObject({ kind: 'skipped', statusText: 'Skipped' });
  });
});

describe('summarySections', () => {
  it('lists each outcome, highlights the waitlists to release, and folds in what was never tried', () => {
    let run = createRun(
      mkPlan(
        [
          { id: 'a', code: 'A', crn: '10001', groupId: 'g' },
          { id: 'b', code: 'B', crn: '10002', groupId: 'g' },
          { id: 'c', code: 'C', crn: '10003', groupId: 'g' },
          { id: 'd', code: 'D', crn: '10004' },
          { id: 'e', code: 'E', crn: '10005' },
          { id: 'f', code: 'F', crn: '10006' },
        ],
        [{ id: 'g', name: 'Core' }],
      ),
      'cyc',
      0,
    );
    let t = 10_000;
    for (const o of ['W', 'R', 'W', 'F', 'X'] as const) {
      t += 1000;
      run = applyOutcome(run, { outcome: o }, t).run;
    }
    const sections = summarySections(summarizeRun(run));
    const get = (key: string) => sections.find((s) => s.key === key);
    expect(get('registered')?.items.map((i) => i.crn)).toEqual(['10002']);
    expect(get('release')).toMatchObject({ urgent: true });
    expect(get('release')?.items.map((i) => i.crn)).toEqual(['10001']);
    expect(get('release')?.items[0]?.note).toBe('dropped by B · 10002');
    expect(get('waitlisted')?.items.map((i) => i.crn)).toEqual(['10004']);
    expect(get('full')?.items.map((i) => i.crn)).toEqual(['10005']);
    expect(get('skipped')?.items.map((i) => i.crn)).toEqual(['10006']);
    expect(get('untried')?.items).toEqual([
      { label: 'C · 10003', crn: '10003', note: 'dropped by B · 10002' },
    ]);
    expect(sections.map((s) => s.key)).toEqual([
      'registered',
      'waitlisted',
      'release',
      'full',
      'skipped',
      'untried',
    ]);
  });

  it('leaves out empty sections, and includes attempts still open when a run was ended early', () => {
    const run = {
      ...applyOutcome(createRun(plan(), 'c', 0), { outcome: 'X' }, 5000).run,
      endedAt: 9000,
    };
    const sections = summarySections(summarizeRun(run));
    expect(sections.map((s) => s.key)).toEqual(['skipped', 'untried']);
    expect(sections[1]?.items).toHaveLength(3);
  });
});

describe('frozenText', () => {
  it('shows the start time in the local time zone', () => {
    expect(frozenText(new Date(2026, 10, 24, 6, 58).getTime())).toBe(
      'Plan frozen at 6:58 AM',
    );
    expect(frozenText(new Date(2026, 10, 24, 15, 5).getTime())).toBe(
      'Plan frozen at 3:05 PM',
    );
  });
});

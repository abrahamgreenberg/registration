import { attemptLabel } from '../core/describe';
import type { Outcome } from '../core/engine';
import { planFingerprint, readiness } from '../core/readiness';
import {
  applyOutcome,
  createRun,
  DRY_RUN_TTL_MS,
  nextUpAttempt,
  runState,
  undoRun,
} from '../core/run';
import type { Run } from '../core/runSchema';
import { getCycle, getPlan, updateCycle } from '../data/repo';
import { getActiveRun, getDryRun, getRun } from '../data/runRepo.read';
import {
  deleteDryRun,
  deleteRun,
  saveDryRun,
  saveRun,
  setActiveRun,
} from '../data/runRepo.write';
import type { ActionCode, ActionResult, RunView } from '../messaging/protocol';
import { withLock } from './lock';

/** Things the handlers do outside storage. Injected so tests can fake them. */
export type Effects = {
  /** True if the text reached the clipboard. */
  copy(text: string): Promise<boolean>;
  /** The run the badge shows (null if none); `dry` marks a practice run. */
  setBadge(run: Run | null, dry?: boolean): Promise<void>;
};

export type HandlerDeps = { now: () => number; effects: Effects };

const LOCK = 'run';

function toView(run: Run): RunView {
  const state = runState(run);
  const next = nextUpAttempt(run);
  return {
    cycleId: run.cycleId,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    autoCopy: run.autoCopy,
    steps: run.events.length,
    finished: state.finished,
    nextUp: next
      ? {
          id: next.id,
          rank: run.plan.attempts.findIndex((a) => a.id === next.id) + 1,
          label: attemptLabel(next),
          title: next.title,
          crn: next.crn,
        }
      : null,
  };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createHandlers({ now, effects }: HandlerDeps) {
  const result = (
    ok: boolean,
    code: ActionCode,
    text: string,
    run: Run | null,
    extra: Partial<ActionResult> = {},
  ): ActionResult => ({
    ok,
    code,
    message: text,
    run: run ? toView(run) : null,
    ...extra,
  });

  /**
   * The dry run, if there is one. A dry run nobody left is dropped after a
   * few hours, so a forgotten one can never keep catching the shortcuts.
   */
  async function currentDry(): Promise<Run | null> {
    const dry = await getDryRun();
    if (!dry) return null;
    if (now() - dry.startedAt > DRY_RUN_TTL_MS) {
      await deleteDryRun();
      return null;
    }
    return dry;
  }

  /** Saves a run where it belongs: memory for a dry run, storage for a real one. */
  const persist = (run: Run, dry: boolean) =>
    dry ? saveDryRun(run) : saveRun(run);

  /**
   * Once a dry run is finished, remember (as a fingerprint of its plan) that
   * this plan was rehearsed, so the cycle's checklist can tick. Never fails the
   * action: the practice itself already worked.
   */
  async function noteDryRunProgress(before: Run, after: Run): Promise<void> {
    if (runState(before).finished || !runState(after).finished) return;
    try {
      await updateCycle(after.cycleId, {
        checklist: { dryRunFingerprint: planFingerprint(after.plan) },
      });
    } catch (e) {
      console.warn('Could not tick the dry run on the checklist', e);
    }
  }

  /**
   * The run actions apply to: the dry run while there is one, otherwise the
   * active run. Or the reason there is none.
   */
  async function loadActive(): Promise<
    { run: Run; dry: boolean } | { failure: ActionResult }
  > {
    const dry = await currentDry();
    if (dry) return { run: dry, dry: true };
    const active = await getActiveRun();
    if (active.unreadable) {
      return {
        failure: result(
          false,
          'run_unreadable',
          'The active-run record is unreadable. Nothing was changed.',
          null,
        ),
      };
    }
    if (active.cycleId === null) {
      return {
        failure: result(
          false,
          'no_active_run',
          'There is no active run.',
          null,
        ),
      };
    }
    const read = await getRun(active.cycleId);
    if (read.kind === 'unreadable') {
      return {
        failure: result(false, 'run_unreadable', read.message, null),
      };
    }
    if (read.kind === 'none') {
      return {
        failure: result(
          false,
          'no_active_run',
          'There is no active run.',
          null,
        ),
      };
    }
    return { run: read.run, dry: false };
  }

  /** The badge for whichever run the actions apply to now. */
  async function refreshBadge(): Promise<void> {
    let run: Run | null = null;
    let dry = false;
    const practice = await currentDry();
    if (practice) {
      run = practice;
      dry = true;
    } else {
      const active = await getActiveRun();
      if (active.cycleId !== null) {
        const read = await getRun(active.cycleId);
        if (read.kind === 'ok') run = read.run;
      }
    }
    try {
      await effects.setBadge(run, dry);
    } catch (e) {
      console.warn('Could not update the toolbar badge', e);
    }
  }

  /** Copies the CRN digits only. Never throws; reports failure. */
  async function copyCrn(crn: string): Promise<boolean> {
    try {
      return await effects.copy(crn);
    } catch (e) {
      console.warn('Could not copy the CRN', e);
      return false;
    }
  }

  /** Runs one action alone, turning a thrown error into a failed result. */
  function guarded(fn: () => Promise<ActionResult>): Promise<ActionResult> {
    return withLock(LOCK, async () => {
      try {
        const out = await fn();
        await refreshBadge();
        return out;
      } catch (e) {
        await refreshBadge();
        return result(
          false,
          'error',
          `Something went wrong: ${message(e)}`,
          null,
        );
      }
    });
  }

  /** After a change that leaves a next course: copy it if autoCopy is on. */
  async function maybeAutoCopy(run: Run): Promise<boolean | undefined> {
    if (!run.autoCopy) return undefined;
    const next = nextUpAttempt(run);
    if (!next) return undefined;
    return copyCrn(next.crn);
  }

  const copyNote = (copied: boolean | undefined) =>
    copied === false ? ' The CRN could not be copied.' : '';

  return {
    startRun: (input: { cycleId: string; restart?: boolean }) =>
      guarded(async () => {
        const cycle = await getCycle(input.cycleId);
        if (!cycle) {
          return result(
            false,
            'cycle_not_found',
            'That cycle no longer exists.',
            null,
          );
        }

        // Going to a real run always leaves any practice run behind.
        await deleteDryRun();

        const existing = await getRun(input.cycleId);
        if (existing.kind === 'unreadable') {
          return result(false, 'run_unreadable', existing.message, null);
        }
        // Runs are independent: another cycle's run never blocks this one.
        // Resuming and viewing need no checks; the plan is already frozen.
        if (existing.kind === 'ok' && input.restart !== true) {
          if (existing.run.endedAt === null) {
            const active = await getActiveRun();
            if (active.cycleId !== input.cycleId)
              await setActiveRun(input.cycleId);
            return result(true, 'resumed', 'Resumed the run.', existing.run);
          }
          return result(
            true,
            'already_ended',
            'This run has ended.',
            existing.run,
          );
        }

        const active = await getActiveRun();
        if (active.unreadable) {
          return result(
            false,
            'run_unreadable',
            'The active-run record is unreadable. Nothing was changed.',
            null,
          );
        }

        const plan = await getPlan(input.cycleId);
        if (plan.attempts.length === 0) {
          return result(
            false,
            'empty_plan',
            'Add courses to this cycle first.',
            null,
          );
        }
        // A new run (or one that replaces an old run) needs a ready cycle.
        if (!readiness(cycle, plan).ready) {
          return result(
            false,
            'not_ready',
            'Finish this cycle’s checklist before starting a run.',
            null,
          );
        }
        const run = createRun(plan, input.cycleId, now());
        await saveRun(run, { active: input.cycleId });
        return result(true, 'started', 'Started the run.', run);
      }),

    applyOutcome: (input: { outcome: Outcome; expectedAttemptId?: string }) =>
      guarded(async () => {
        const loaded = await loadActive();
        if ('failure' in loaded) return loaded.failure;
        const { run } = loaded;
        if (run.endedAt !== null) {
          return result(false, 'finished', 'This run has ended.', run);
        }

        const out = applyOutcome(run, input, now());
        const { kind } = out.result;
        if (kind === 'ignored_duplicate') {
          return result(
            false,
            'ignored_duplicate',
            'Ignored a repeated press.',
            run,
            {
              apply: out.result,
            },
          );
        }
        if (kind === 'stale') {
          return result(
            false,
            'stale',
            'The next course changed. Check the panel.',
            run,
            { apply: out.result },
          );
        }
        if (kind === 'finished') {
          return result(false, 'finished', 'This run has finished.', run, {
            apply: out.result,
          });
        }
        if (out.result.kind === 'rejected') {
          return result(false, 'rejected', out.result.reason, run, {
            apply: out.result,
          });
        }

        await persist(out.run, loaded.dry);
        if (loaded.dry) await noteDryRunProgress(run, out.run);
        const copied = await maybeAutoCopy(out.run);
        return result(
          true,
          'applied',
          `Marked ${input.outcome}.${copyNote(copied)}`,
          out.run,
          { apply: out.result, ...(copied === undefined ? {} : { copied }) },
        );
      }),

    undo: () =>
      guarded(async () => {
        const loaded = await loadActive();
        if ('failure' in loaded) return loaded.failure;
        const { run: next, undone } = undoRun(loaded.run);
        if (undone === null) {
          return result(
            false,
            'nothing_to_undo',
            'Nothing to undo.',
            loaded.run,
          );
        }
        await persist(next, loaded.dry);
        const copied = await maybeAutoCopy(next);
        return result(
          true,
          'undone',
          `Undid the last outcome.${copyNote(copied)}`,
          next,
          copied === undefined ? {} : { copied },
        );
      }),

    copyNext: () =>
      guarded(async () => {
        const loaded = await loadActive();
        if ('failure' in loaded) return loaded.failure;
        const next = nextUpAttempt(loaded.run);
        if (!next || loaded.run.endedAt !== null) {
          return result(
            false,
            'nothing_to_copy',
            'There is nothing left to copy.',
            loaded.run,
          );
        }
        const copied = await copyCrn(next.crn);
        return copied
          ? result(true, 'copied', `Copied ${next.crn}.`, loaded.run, {
              copied,
            })
          : result(false, 'error', `Could not copy ${next.crn}.`, loaded.run, {
              copied,
            });
      }),

    setAutoCopy: (input: { value: boolean }) =>
      guarded(async () => {
        const loaded = await loadActive();
        if ('failure' in loaded) return loaded.failure;
        const run = { ...loaded.run, autoCopy: input.value };
        await persist(run, loaded.dry);
        return result(true, 'setting_saved', 'Saved.', run);
      }),

    endRun: () =>
      guarded(async () => {
        const loaded = await loadActive();
        if ('failure' in loaded) return loaded.failure;
        if (loaded.dry) {
          await deleteDryRun();
          return result(true, 'ended', 'Left the dry run.', null);
        }
        if (loaded.run.endedAt !== null) {
          return result(
            true,
            'ended',
            'The run had already ended.',
            loaded.run,
          );
        }
        const run = { ...loaded.run, endedAt: now() };
        await saveRun(run);
        return result(true, 'ended', 'Ended the run.', run);
      }),

    /**
     * Starts a practice run: a run in every way (copy, auto-copy, shortcuts,
     * badge) except that it is kept in memory only. It needs no checklist and
     * works while a real run is in progress; that run is not touched.
     */
    startDryRun: (input: { cycleId: string }) =>
      guarded(async () => {
        const cycle = await getCycle(input.cycleId);
        if (!cycle) {
          return result(
            false,
            'cycle_not_found',
            'That cycle no longer exists.',
            null,
          );
        }
        const plan = await getPlan(input.cycleId);
        if (plan.attempts.length === 0) {
          return result(
            false,
            'empty_plan',
            'Add courses to this cycle first.',
            null,
          );
        }
        const run = createRun(plan, input.cycleId, now());
        await saveDryRun(run);
        return result(true, 'started', 'Started a dry run.', run);
      }),

    /** Leaves the dry run and forgets it. Safe to call twice. */
    endDryRun: () =>
      guarded(async () => {
        await deleteDryRun();
        return result(true, 'ended', 'Left the dry run.', null);
      }),

    discardRun: (input: { cycleId: string }) =>
      guarded(async () => {
        const read = await getRun(input.cycleId);
        if (read.kind === 'unreadable') {
          return result(false, 'run_unreadable', read.message, null);
        }
        if (read.kind === 'none') {
          return result(
            true,
            'discarded',
            'There was no run to discard.',
            null,
          );
        }
        const active = await getActiveRun();
        await deleteRun(input.cycleId, {
          clearActive: active.cycleId === input.cycleId,
        });
        return result(true, 'discarded', 'Discarded the run.', null);
      }),
  };
}

export type Handlers = ReturnType<typeof createHandlers>;

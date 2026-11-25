import { defineExtensionMessaging } from '@webext-core/messaging';
import type { Outcome } from '../core/engine';
import type { ApplyResult } from '../core/run';

/** What the UI needs to show a run, without reading the whole record. */
export type RunView = {
  cycleId: string;
  startedAt: number;
  endedAt: number | null;
  autoCopy: boolean;
  steps: number;
  finished: boolean;
  nextUp: {
    id: string;
    rank: number;
    label: string;
    title: string;
    crn: string;
  } | null;
};

export type ActionCode =
  | 'started'
  | 'resumed'
  | 'already_ended'
  | 'other_run_active'
  | 'applied'
  | 'undone'
  | 'copied'
  | 'ended'
  | 'setting_saved'
  | 'ignored_duplicate'
  | 'stale'
  | 'finished'
  | 'rejected'
  | 'nothing_to_undo'
  | 'nothing_to_copy'
  | 'no_active_run'
  | 'empty_plan'
  | 'cycle_not_found'
  | 'not_ready'
  | 'run_unreadable'
  | 'error';

export type ActionResult = {
  ok: boolean;
  code: ActionCode;
  message: string;
  run: RunView | null;
  /** For applyOutcome: what the pure function decided. */
  apply?: ApplyResult;
  /** True or false once a copy was attempted; absent if none was. */
  copied?: boolean;
};

export interface ProtocolMap {
  /**
   * Starts, or resumes, the one run. `restart` replaces whatever run there is
   * (this cycle's, another's, or one that cannot be read); without it, another
   * cycle's run in progress refuses the start.
   */
  startRun(data: { cycleId: string; restart?: boolean }): ActionResult;
  applyOutcome(data: {
    outcome: Outcome;
    expectedAttemptId?: string;
  }): ActionResult;
  undo(): ActionResult;
  copyNext(): ActionResult;
  setAutoCopy(data: { value: boolean }): ActionResult;
  /** Clears the run (a dry run if one is showing), finished or not. */
  endRun(): ActionResult;
  /** A practice run: the same as a run, but only kept in memory. */
  startDryRun(data: { cycleId: string }): ActionResult;
  endDryRun(): ActionResult;
}

export const { sendMessage, onMessage } =
  defineExtensionMessaging<ProtocolMap>();

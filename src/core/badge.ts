import { attemptLabel } from './describe';
import { nextUpAttempt, runState } from './run';
import type { Run } from './runSchema';

export type BadgeInfo = {
  /** Empty hides the badge. */
  text: string;
  color: 'idle' | 'running' | 'done' | 'dry';
  title: string;
};

const IDLE: BadgeInfo = {
  text: '',
  color: 'idle',
  title: 'Registration Copilot',
};

/**
 * What the toolbar badge shows for a run: the next course's rank while
 * running, a check mark when finished, nothing otherwise (no run, or one that
 * was ended before it finished). A dry run uses its own (amber) color.
 */
export function badgeFor(run: Run | null, dry = false): BadgeInfo {
  if (!run) return IDLE;
  if (runState(run).finished) {
    return dry
      ? { text: '✓', color: 'dry', title: 'Dry run finished' }
      : { text: '✓', color: 'done', title: 'Run finished' };
  }
  const next = nextUpAttempt(run);
  if (run.endedAt !== null || !next) return IDLE;
  const rank = run.plan.attempts.findIndex((a) => a.id === next.id) + 1;
  return {
    text: String(rank),
    color: dry ? 'dry' : 'running',
    title: dry
      ? `Dry run (practice): next is ${attemptLabel(next)}`
      : `Registration Copilot: next is ${attemptLabel(next)}`,
  };
}

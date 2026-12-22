// The only place storage key strings are written.

const CYCLE_PREFIX = 'cycle:';
const PLAN_PREFIX = 'plan:';

export const metaKey = () => 'meta';
export const indexKey = () => 'index';
export const cycleKey = (id: string) => `${CYCLE_PREFIX}${id}`;
export const planKey = (cycleId: string) => `${PLAN_PREFIX}${cycleId}`;

/** The one run: in progress, or finished and waiting to be cleared. */
export const currentRunKey = () => 'currentRun';
/** When each cycle's run was last started: { [cycleId]: timestamp }. */
export const lastRanKey = () => 'lastRan';
export const backupMetaKey = () => 'backupMeta';
/** The first-run walkthrough's progress. Missing means never show it. */
export const onboardingKey = () => 'onboarding';
/**
 * The dry run (a practice run). Lives in session storage only, so it is never
 * saved to disk and is gone when the browser closes.
 */
export const dryRunKey = () => 'dryRun';

export const isCycleKey = (key: string) => key.startsWith(CYCLE_PREFIX);

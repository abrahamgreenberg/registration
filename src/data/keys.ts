// The only place storage key strings are written.

const CYCLE_PREFIX = 'cycle:';
const PLAN_PREFIX = 'plan:';
const RUN_PREFIX = 'run:';

export const metaKey = () => 'meta';
export const indexKey = () => 'index';
export const cycleKey = (id: string) => `${CYCLE_PREFIX}${id}`;
export const planKey = (cycleId: string) => `${PLAN_PREFIX}${cycleId}`;

export const runKey = (cycleId: string) => `${RUN_PREFIX}${cycleId}`;
export const activeRunKey = () => 'activeRun';
export const backupMetaKey = () => 'backupMeta';
/**
 * The dry run (a practice run). Lives in session storage only, so it is never
 * saved to disk and is gone when the browser closes.
 */
export const dryRunKey = () => 'dryRun';

export const isCycleKey = (key: string) => key.startsWith(CYCLE_PREFIX);
export const isRunKey = (key: string) => key.startsWith(RUN_PREFIX);

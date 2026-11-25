import { z } from 'zod';
import { Plan } from './schema';

const RunEvent = z.object({
  attemptId: z.string(),
  outcome: z.enum(['R', 'W', 'F', 'X']),
});

export const Run = z.object({
  cycleId: z.string(),
  startedAt: z.number(),
  /** Set by End run, or when the run finishes. */
  endedAt: z.number().nullable().default(null),
  /** Frozen snapshot taken at start; later edits to the cycle never change it. */
  plan: Plan,
  events: z.array(RunEvent),
  /** Copy the next CRN after every outcome. */
  autoCopy: z.boolean().default(true),
  /** For the duplicate-press guard. */
  lastAppliedAt: z.number().default(0),
});

export const ActiveRun = z.object({ cycleId: z.string().nullable() });

export type Run = z.infer<typeof Run>;
export type ActiveRun = z.infer<typeof ActiveRun>;

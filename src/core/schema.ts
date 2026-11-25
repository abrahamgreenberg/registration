import { z } from 'zod';
import { CRN_PATTERN } from './limits';

export const SCHEMA_VERSION = 1;

export const Attempt = z.object({
  id: z.string(),
  crn: z.string().regex(CRN_PATTERN),
  code: z.string().max(20).default(''),
  title: z.string().max(80).default(''),
  groupId: z.string().nullable().default(null),
  note: z.string().max(200).default(''),
  onRegistered: z
    .object({ alsoRetire: z.array(z.string()).default([]) })
    .default({ alsoRetire: [] }),
  onWaitlisted: z.enum(['keep', 'secure']).default('keep'),
  onFull: z.enum(['next', 'retryOnce']).default('next'),
});

export const Group = z.object({
  id: z.string(),
  name: z.string().min(1).max(40),
  need: z.number().int().min(1).default(1),
});

export const Plan = z.object({
  cycleId: z.string(),
  groups: z.array(Group),
  attempts: z.array(Attempt),
});

/**
 * "Is this cycle ready for registration day?" Two ticks are the person's own;
 * the dry run is ticked by the app: it remembers a fingerprint of the plan that
 * was rehearsed (nothing else about the rehearsal is kept).
 */
export const Checklist = z.object({
  coursesAdded: z.boolean().default(false),
  remindersSet: z.boolean().default(false),
  dryRunFingerprint: z.string().max(64).nullable().default(null),
});

export const Cycle = z.object({
  id: z.string(),
  name: z.string().min(1).max(60),
  kind: z.enum(['priority', 'open', 'adddrop', 'custom']),
  opensAt: z.string().datetime(),
  timeZone: z.string(),
  checklist: Checklist.default({
    coursesAdded: false,
    remindersSet: false,
    dryRunFingerprint: null,
  }),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type Attempt = z.infer<typeof Attempt>;
export type Group = z.infer<typeof Group>;
export type Plan = z.infer<typeof Plan>;
export type Cycle = z.infer<typeof Cycle>;
export type Checklist = z.infer<typeof Checklist>;

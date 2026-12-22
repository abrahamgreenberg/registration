import { z } from 'zod';

/**
 * The first-run walkthrough: a short tour of the planner, then a few tips in
 * the side panel on the first run. It starts only when Chrome reports a fresh
 * install. With no record at all (an older install, the demo site, the
 * recorded demos) nothing is shown, so neither can ever pop up by accident.
 */
export const Onboarding = z.object({
  tour: z.enum(['pending', 'done']),
  /** Index into TOUR_STEPS. */
  step: z.number().int().min(0),
  /** The side panel's "how a run works" card. */
  runTips: z.enum(['pending', 'done']),
});
export type Onboarding = z.infer<typeof Onboarding>;

export const TOUR_STEPS = [
  'welcome',
  'new-cycle',
  'quick-add',
  'courses',
  'checklist',
  'dry-run',
] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

/** The steps that live inside a cycle's editor. */
export const EDITOR_STEPS: readonly TourStep[] = [
  'quick-add',
  'courses',
  'checklist',
  'dry-run',
];

export const freshOnboarding = (): Onboarding => ({
  tour: 'pending',
  step: 0,
  runTips: 'pending',
});

/** The tour step to show now, or null when the tour is over or never began. */
export function currentStep(o: Onboarding | null): TourStep | null {
  if (o?.tour !== 'pending') return null;
  return TOUR_STEPS[o.step] ?? null;
}

/** Moves to `step`; past the last one the tour is done. */
export function goTo(o: Onboarding, step: TourStep | number): Onboarding {
  const index = typeof step === 'number' ? step : TOUR_STEPS.indexOf(step);
  if (index >= TOUR_STEPS.length) return { ...o, tour: 'done' };
  return { ...o, tour: 'pending', step: Math.max(0, index) };
}

export const next = (o: Onboarding) => goTo(o, o.step + 1);
export const back = (o: Onboarding) => goTo(o, o.step - 1);
export const finishTour = (o: Onboarding): Onboarding => ({
  ...o,
  tour: 'done',
});
export const finishRunTips = (o: Onboarding): Onboarding => ({
  ...o,
  runTips: 'done',
});
/** Skipping turns off the run tips too: the visitor asked for no help. */
export const skipAll = (o: Onboarding): Onboarding => ({
  ...o,
  tour: 'done',
  runTips: 'done',
});

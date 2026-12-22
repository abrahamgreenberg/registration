import { describe, expect, it } from 'vitest';
import {
  back,
  currentStep,
  finishRunTips,
  finishTour,
  freshOnboarding,
  goTo,
  next,
  Onboarding,
  skipAll,
  TOUR_STEPS,
} from '../onboarding';

describe('onboarding', () => {
  it('shows nothing without a record (older installs, the demo site, the films)', () => {
    expect(currentStep(null)).toBeNull();
  });

  it('starts at the welcome with run tips pending', () => {
    const o = freshOnboarding();
    expect(currentStep(o)).toBe('welcome');
    expect(o.runTips).toBe('pending');
    expect(Onboarding.safeParse(o).success).toBe(true);
  });

  it('walks every step in order, then is done', () => {
    let o = freshOnboarding();
    const seen = [];
    for (let i = 0; i < TOUR_STEPS.length; i++) {
      seen.push(currentStep(o));
      o = next(o);
    }
    expect(seen).toEqual([...TOUR_STEPS]);
    expect(o.tour).toBe('done');
    expect(currentStep(o)).toBeNull();
    expect(o.runTips).toBe('pending');
  });

  it('jumps to a named step and never goes back before the start', () => {
    const o = goTo(freshOnboarding(), 'quick-add');
    expect(currentStep(o)).toBe('quick-add');
    expect(currentStep(back(back(back(back(o)))))).toBe('welcome');
  });

  it('finishing the tour keeps the run tips for the first run', () => {
    const o = finishTour(goTo(freshOnboarding(), 'checklist'));
    expect(currentStep(o)).toBeNull();
    expect(o.runTips).toBe('pending');
    expect(finishRunTips(o).runTips).toBe('done');
  });

  it('skipping turns everything off', () => {
    const o = skipAll(freshOnboarding());
    expect(currentStep(o)).toBeNull();
    expect(o.runTips).toBe('done');
  });

  it('a step past the end of an older list reads as nothing to show', () => {
    expect(currentStep({ ...freshOnboarding(), step: 99 })).toBeNull();
  });
});

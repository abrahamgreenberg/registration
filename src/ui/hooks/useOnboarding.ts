import type { Onboarding } from '../../core/onboarding';
import { onboardingKey } from '../../data/keys';
import { getOnboarding, saveOnboarding } from '../../data/onboardingRepo';
import { onStorageChange, useLiveQuery } from './useLiveQuery';

const subscribe = onStorageChange(
  (changes, area) => area === 'local' && onboardingKey() in changes,
);

/**
 * The walkthrough's progress, live across the planner and the side panel.
 * `onboarding` is null when there is nothing to show.
 */
export function useOnboarding() {
  const { data, loading } = useLiveQuery(getOnboarding, subscribe);
  const onboarding = data ?? null;
  const update = (change: (o: Onboarding) => Onboarding) => {
    if (onboarding) {
      saveOnboarding(change(onboarding)).catch((e) =>
        console.warn('Saving the tour failed', e),
      );
    }
  };
  return { onboarding, loading, update };
}

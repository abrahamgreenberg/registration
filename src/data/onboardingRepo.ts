import { browser } from 'wxt/browser';
import { freshOnboarding, Onboarding } from '../core/onboarding';
import { onboardingKey } from './keys';

const area = () => browser.storage.local;

/** Null when there is no record (never show anything) or it is unreadable. */
export async function getOnboarding(): Promise<Onboarding | null> {
  const raw = (await area().get(onboardingKey()))[onboardingKey()];
  if (raw === undefined) return null;
  const parsed = Onboarding.safeParse(raw);
  if (!parsed.success) {
    console.warn(
      `Ignoring unreadable record "${onboardingKey()}"`,
      parsed.error,
    );
    return null;
  }
  return parsed.data;
}

export async function saveOnboarding(o: Onboarding): Promise<void> {
  await area().set({ [onboardingKey()]: Onboarding.parse(o) });
}

/** Starts the walkthrough from the beginning (on install, or replayed). */
export const startOnboarding = () => saveOnboarding(freshOnboarding());

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { finishTour, freshOnboarding } from '../../core/onboarding';
import { onboardingKey } from '../keys';
import {
  getOnboarding,
  saveOnboarding,
  startOnboarding,
} from '../onboardingRepo';

describe('onboardingRepo', () => {
  beforeEach(() => fakeBrowser.reset());

  it('reads null when nothing was ever written', async () => {
    expect(await getOnboarding()).toBeNull();
  });

  it('starts fresh and saves progress', async () => {
    await startOnboarding();
    expect(await getOnboarding()).toEqual(freshOnboarding());
    await saveOnboarding(finishTour(freshOnboarding()));
    expect((await getOnboarding())?.tour).toBe('done');
  });

  it('treats an unreadable record as nothing to show', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await browser.storage.local.set({ [onboardingKey()]: { tour: 'maybe' } });
    expect(await getOnboarding()).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('refuses to save a bad record', async () => {
    await expect(
      saveOnboarding({ ...freshOnboarding(), step: -1 }),
    ).rejects.toThrow();
  });
});

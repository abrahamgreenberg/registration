import { browser } from 'wxt/browser';
import { type BadgeInfo, badgeFor } from '../core/badge';
import { DRY_RUN_TTL_MS } from '../core/run';
import type { Run } from '../core/runSchema';
import { getActiveRun, getDryRun, getRun } from '../data/runRepo.read';
import { copyText } from './clipboard';
import type { Effects } from './handlers';

// The same colors as tokens.css (blue accent, teal ready, grey empty). The
// service worker has no CSS, so they are written out here.
export const BADGE_COLORS: Record<BadgeInfo['color'], string> = {
  running: '#2456d1',
  done: '#0b6b5d',
  idle: '#454852',
  dry: '#9a4400',
};
const ALERT_COLOR = '#b42318';

const OUTCOME_FLASH_MS = 1200;
const COPY_FAILED_FLASH_MS = 3000;
export const COPY_FAILED_TITLE =
  'Could not copy. Open the panel and use the Copy button.';

type ActionApi = {
  setBadgeText(details: { text: string }): Promise<void>;
  setBadgeBackgroundColor(details: { color: string }): Promise<void>;
  setTitle(details: { title: string }): Promise<void>;
};

export type BadgeDeps = {
  action: ActionApi;
  copy(text: string): Promise<boolean>;
  /** What the badge should show now: the dry run if there is one, else the active run. */
  loadActiveRun(): Promise<{ run: Run | null; dry: boolean }>;
  setTimer(fn: () => void, ms: number): unknown;
};

/**
 * The real effects, plus short-lived badge flashes. Every setBadge call
 * rewrites text, color and title completely, so a flash that outlives the
 * service worker is simply overwritten by the next one.
 */
export function createBadgeEffects(deps: BadgeDeps) {
  let flashId = 0;

  async function paint(text: string, color: string, title: string) {
    await deps.action.setBadgeText({ text });
    await deps.action.setBadgeBackgroundColor({ color });
    await deps.action.setTitle({ title });
  }

  async function setBadge(run: Run | null, dry = false): Promise<void> {
    const info = badgeFor(run, dry);
    await paint(info.text, BADGE_COLORS[info.color], info.title);
  }

  /** Re-reads storage and rewrites the whole badge. */
  async function refresh(): Promise<void> {
    const { run, dry } = await deps.loadActiveRun();
    await setBadge(run, dry);
  }

  async function flash(
    text: string,
    color: string,
    title: string,
    ms: number,
  ): Promise<void> {
    const id = ++flashId;
    await paint(text, color, title);
    deps.setTimer(() => {
      // A newer flash owns the badge now.
      if (id === flashId) void refresh().catch(() => {});
    }, ms);
  }

  const effects: Effects = { copy: deps.copy, setBadge };

  return {
    effects,
    refresh,
    /** After a shortcut changed an outcome: show R, W or F briefly. */
    flashOutcome: (letter: string) =>
      flash(letter, BADGE_COLORS.running, `Marked ${letter}`, OUTCOME_FLASH_MS),
    flashCopyFailed: () =>
      flash('!', ALERT_COLOR, COPY_FAILED_TITLE, COPY_FAILED_FLASH_MS),
    flashNoRun: () =>
      flash('—', BADGE_COLORS.idle, 'No run is active', OUTCOME_FLASH_MS),
  };
}

async function loadActiveRun(): Promise<{ run: Run | null; dry: boolean }> {
  const dry = await getDryRun();
  if (dry && Date.now() - dry.startedAt <= DRY_RUN_TTL_MS) {
    return { run: dry, dry: true };
  }
  const active = await getActiveRun();
  if (active.cycleId === null) return { run: null, dry: false };
  const read = await getRun(active.cycleId);
  return { run: read.kind === 'ok' ? read.run : null, dry: false };
}

/** The real effects, wired to chrome.action and the clipboard. */
export const badgeEffects = createBadgeEffects({
  action: {
    setBadgeText: (d) => browser.action.setBadgeText(d),
    setBadgeBackgroundColor: (d) => browser.action.setBadgeBackgroundColor(d),
    setTitle: (d) => browser.action.setTitle(d),
  },
  copy: copyText,
  loadActiveRun,
  setTimer: (fn, ms) => setTimeout(fn, ms),
});

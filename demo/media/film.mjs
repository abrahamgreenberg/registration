// Films product demos of the built extension, procedurally.
//
//   pnpm demo list              what can be filmed
//   pnpm demo setup             one clip
//   pnpm demo autocopy keyboard several clips
//   pnpm demo all               everything
//
// Needs ffmpeg on PATH, or FFMPEG=/path/to/ffmpeg. Output goes to docs/media/.
//
// Each clip copies the build, adds a "stage" page (a browser window with a fake
// registration site and the real side panel beside it), gets the app into the
// starting state it needs, then replays a scripted session with an animated
// cursor while recording every frame the browser paints.

import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const OUT = resolve('docs/media');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ helpers

function launch(profile, ext) {
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1600, height: 900 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
}

async function extensionId(ctx) {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker');
  await skipOnboarding(ctx);
  return new URL(sw.url()).host;
}

/**
 * A fresh profile is a real install, so the extension starts its first-run
 * tour and opens the planner for it. The films show a returning user: mark the
 * tour done and close that tab before anything is filmed.
 */
async function skipOnboarding(ctx) {
  const read = () =>
    ctx
      .serviceWorkers()[0]
      .evaluate(() =>
        chrome.storage.local.get('onboarding').then((r) => r.onboarding),
      );
  let record = await read();
  for (let i = 0; i < 30 && !record; i++) {
    await sleep(100);
    record = await read();
  }
  if (record?.tour === 'pending') {
    // The record is written before the tab opens; give the tab a moment.
    for (let i = 0; i < 30; i++) {
      if (ctx.pages().some((p) => p.url().includes('/options.html'))) break;
      await sleep(100);
    }
  }
  await ctx.serviceWorkers()[0].evaluate(() =>
    chrome.storage.local.set({
      onboarding: { tour: 'done', step: 0, runTips: 'done' },
    }),
  );
  for (const p of ctx.pages()) {
    if (p.url().includes('/options.html')) await p.close();
  }
}

/** Unfilmed: a cycle of sample courses with its checklist complete. */
async function prepareReady(ctx, id) {
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${id}/options.html`);
  await page.locator('button[aria-haspopup]').first().click();
  await page.getByRole('menuitem', { name: 'Add sample data' }).click();
  await page.getByRole('button', { name: 'Open' }).click();
  const name = page.locator('input[value^="Sample cycle"]');
  await name.fill('Fall 2026 priority registration');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  // Ticks are saved one after another; wait for each so none is overwritten.
  for (const label of [/Added all your courses/, /Set a reminder/]) {
    const box = page.getByRole('checkbox', { name: label });
    for (let i = 0; i < 5 && !(await box.isChecked()); i++) {
      await box.click();
      await page.waitForTimeout(600);
    }
  }
  await page.getByRole('button', { name: 'Try a dry run' }).click();
  const side = await ctx.newPage();
  await side.goto(`chrome-extension://${id}/sidepanel.html`);
  // Wait for the panel to show the dry run, answer everything, and wait for
  // the finished summary before leaving (a slow machine may render late).
  await side
    .getByText(/next up/i)
    .first()
    .waitFor({ timeout: 15000 });
  for (let i = 0; i < 60 && (await side.getByText(/next up/i).count()); i++) {
    await side.keyboard.press('r');
    await side.waitForTimeout(150);
  }
  await side
    .getByText(/finished/i)
    .first()
    .waitFor({ timeout: 15000 });
  await side
    .getByRole('button', { name: /Leave dry run/ })
    .first()
    .click();
  // The dry run is saved by the service worker; wait until it shows as done.
  const start = page.getByRole('button', { name: 'Start run' });
  for (let i = 0; i < 50 && !(await start.isEnabled()); i++) {
    await page.waitForTimeout(200);
  }
  if (!(await start.isEnabled())) {
    const left = await page
      .getByText(/steps? left/)
      .first()
      .textContent();
    throw new Error(`The cycle never became ready (${left})`);
  }
  await page.close();
  await side.close();
}

/** The director: everything a scene needs to move the cursor and talk. */
function director(page, sw) {
  const d = {
    page,
    sw,
    sleep,
    opt: page.frameLocator('#options'),
    side: page.frameLocator('#side'),
    reg: page.frameLocator('#reg'),
  };
  d.stage = (fn, ...args) =>
    page.evaluate(([f, a]) => window.stage[f](...a), [fn, args]);
  d.caption = async (text, ms = 0) => {
    await d.stage('caption', text);
    await sleep(ms);
  };

  let cursor = { x: 800, y: 450 };
  d.moveTo = async (x, y, ms = 700) => {
    await d.stage('cursorTo', x, y, ms);
    const from = cursor;
    const steps = Math.max(8, Math.round(ms / 35));
    for (let i = 1; i <= steps; i++) {
      const p = i / steps;
      const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      await page.mouse.move(
        from.x + (x - from.x) * e,
        from.y + (y - from.y) * e,
      );
      await sleep(ms / steps);
    }
    cursor = { x, y };
  };
  /** Glide to an element without clicking it. */
  d.hover = async (loc, ms = 700) => {
    const b = await loc.boundingBox();
    if (!b) throw new Error('nothing to hover');
    await d.moveTo(b.x + b.width / 2, b.y + b.height / 2, ms);
  };
  d.click = async (loc, ms = 700) => {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    if (!b) throw new Error('nothing to click');
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await d.moveTo(x, y, ms);
    await sleep(100);
    await d.stage('ripple', x, y);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(200);
  };
  /** Clicks just right of an element, e.g. a row's empty space. */
  d.clickBeside = async (loc, dx = 60, ms = 700) => {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    if (!b) throw new Error('nothing to click');
    const x = b.x + b.width + dx;
    const y = b.y + b.height / 2;
    await d.moveTo(x, y, ms);
    await sleep(100);
    await d.stage('ripple', x, y);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(200);
  };
  d.type = async (loc, text, delay = 55, ms = 600) => {
    await d.click(loc, ms);
    await page.keyboard.type(text, { delay });
  };
  d.keys = async (keys, gap = 600) => {
    for (const k of keys) {
      await page.keyboard.press(k);
      await sleep(gap);
    }
  };
  d.scrollOptions = async (top) => {
    const f = page.frames().find((fr) => fr.url().includes('options.html'));
    await f.evaluate(
      (y) => window.scrollTo({ top: y, behavior: 'smooth' }),
      top,
    );
  };
  d.openTab = async (name) => {
    const tab = page.locator(`#tab-${name}`);
    const b = await tab.boundingBox();
    await d.moveTo(b.x + b.width / 2, b.y + b.height / 2, 800);
    await d.stage('ripple', b.x + b.width / 2, b.y + b.height / 2);
    await d.stage('tab', name);
    await sleep(500);
  };
  /** The CRN the panel is offering, or null when the run is over. */
  d.nextCrn = async () => {
    const h2 = d.side.locator('section[aria-label="Next up"] h2');
    if (!(await h2.count())) return null;
    return ((await h2.textContent()) ?? '').match(/\d{5}/)?.[0] ?? null;
  };
  d.remaining = () => d.side.getByText(/next up/i).count();
  /** The extension icon's real badge, mirrored onto the stage. */
  d.syncBadge = async () => {
    const [text, rgba] = await sw.evaluate(async () => [
      await chrome.action.getBadgeText({}),
      await chrome.action.getBadgeBackgroundColor({}),
    ]);
    const [r, g, b] = rgba;
    await d.stage('badge', text, `rgb(${r},${g},${b})`);
  };
  /**
   * A global shortcut, as if pressed anywhere in the browser. Playwright cannot
   * press browser-level shortcuts, so this fires the extension's real
   * onCommand listener and shows the keys on screen.
   */
  d.shortcut = async (command, keys, { quick = false, gap } = {}) => {
    // `gap` is the total time the shortcut takes, in milliseconds.
    const total = gap ?? (quick ? 600 : 1500);
    const t = total / 1500;
    await d.stage('keys', keys);
    await sleep(350 * t);
    await d.stage('keys', keys, true);
    await sw.evaluate(
      (name) => chrome.commands.onCommand.dispatch(name),
      command,
    );
    await sleep(150 * t);
    await d.syncBadge();
    await sleep(750 * t);
    await d.stage('keys', null);
    await d.syncBadge();
    await sleep(250 * t);
  };
  /** Like registerOne, but every panel action is a global shortcut. */
  d.registerWithShortcuts = async (
    row,
    { copy = false, fast = false } = {},
  ) => {
    const crn = await d.nextCrn();
    if (!crn) return null;
    if (copy) await d.shortcut('copy-next', ['Alt', 'Shift', 'C']);
    await d.click(
      d.reg.getByLabel(`CRN ${row}`, { exact: true }),
      fast ? 450 : 600,
    );
    await page.keyboard.insertText(crn);
    await sleep(fast ? 150 : 250);
    await page.keyboard.press('Enter');
    await sleep(fast ? 800 : 1100);
    const status = await d.reg
      .locator('tbody tr')
      .nth(row - 1)
      .textContent();
    const [command, letter] = /Registered/.test(status ?? '')
      ? ['mark-registered', 'R']
      : /Waitlisted/.test(status ?? '')
        ? ['mark-waitlisted', 'W']
        : ['mark-full', 'F'];
    await d.shortcut(command, ['Alt', 'Shift', letter], { quick: fast });
    return letter;
  };
  /**
   * One course on the registration site, answered with global shortcuts and
   * no mouse: paste, submit, read the site's answer, press the shortcut. Every
   * visible step lasts `gap` ms. The first row needs `click` to focus the form.
   */
  d.runRow = async (row, { gap, click = false, copy = false } = {}) => {
    const crn = await d.nextCrn();
    if (!crn) return null;
    if (copy) await d.shortcut('copy-next', ['Alt', 'Shift', 'C'], { gap });
    if (click)
      await d.click(d.reg.getByLabel(`CRN ${row}`, { exact: true }), 800);
    await page.keyboard.insertText(crn); // the paste
    await sleep(gap);
    await page.keyboard.press('Enter'); // submit
    await sleep(gap);
    const status = await d.reg
      .locator('tbody tr')
      .nth(row - 1)
      .textContent();
    const [command, letter] = /Registered/.test(status ?? '')
      ? ['mark-registered', 'R']
      : /Waitlisted/.test(status ?? '')
        ? ['mark-waitlisted', 'W']
        : ['mark-full', 'F'];
    await d.shortcut(command, ['Alt', 'Shift', letter], { gap });
    return letter;
  };
  d.card = (h, p) => d.stage('card', true, h, p);

  /**
   * Pastes the panel's CRN into the registration page's next row, submits, and
   * tells the panel what the page said. The CRN is already on the clipboard
   * (auto-copy), so only the first course needs a click on Copy.
   */
  d.registerOne = async (row, { copy = false, fast = false } = {}) => {
    const crn = await d.nextCrn();
    if (!crn) return null;
    const ms = fast ? 500 : 700;
    if (copy)
      await d.click(
        d.side.locator('button[aria-label^="Copy CRN"]').first(),
        ms,
      );
    await d.click(d.reg.getByLabel(`CRN ${row}`, { exact: true }), ms);
    await page.keyboard.insertText(crn);
    await sleep(fast ? 150 : 300);
    await d.click(d.reg.getByRole('button', { name: 'Submit changes' }), ms);
    await sleep(fast ? 800 : 1100);
    const status = await d.reg
      .locator('tbody tr')
      .nth(row - 1)
      .textContent();
    const outcome = /Registered/.test(status)
      ? 'Registered'
      : /Waitlisted/.test(status)
        ? 'Waitlisted'
        : 'Full';
    await d.click(
      d.side.getByRole('button', { name: new RegExp(`^${outcome}`) }).first(),
      ms,
    );
    await sleep(fast ? 500 : 800);
    return outcome;
  };
  return d;
}

// -------------------------------------------------------------------- clips

const clips = {
  setup: {
    kind: 'mp4',
    needs: 'fresh',
    about: 'Video: create a cycle, add courses, set rules, dry run',
    async run(d) {
      const { opt, side } = d;
      await d.sleep(1800);
      await d.stage('card', false);
      await d.sleep(800);

      await d.caption('Create a cycle for each registration window', 1800);
      await d.click(
        opt.getByRole('button', { name: 'New cycle' }).first(),
        900,
      );
      await d.type(
        opt.getByLabel('Name'),
        'Fall 2026 priority registration',
        45,
      );
      await d.sleep(500);
      await d.click(opt.getByRole('button', { name: 'Create cycle' }), 700);
      await d.sleep(600);
      await d.click(opt.getByRole('button', { name: 'Open' }), 800);
      await d.sleep(600);

      await d.caption(
        'Add your courses in the order you want to try them',
        1500,
      );
      await d.scrollOptions(380);
      await d.sleep(900);
      const courses = [
        ['21001', 'CS 101', 'Intro to Programming'],
        ['21002', 'MATH 201', 'Calculus II'],
        ['21003', 'ENG 110', 'Academic Writing'],
      ];
      for (const [crn, code, title] of courses) {
        await d.type(opt.locator('#quick-crn'), crn, 50, 500);
        await d.type(opt.locator('#quick-code'), code, 50, 400);
        await d.type(opt.locator('#quick-title'), title, 35, 400);
        await d.page.keyboard.press('Enter');
        await d.sleep(500);
      }
      await d.sleep(900);

      await d.caption('Click a course to set its rules', 1500);
      await d.clickBeside(
        opt.getByText('21002', { exact: true }).first(),
        60,
        900,
      );
      await d.sleep(900);
      await d.caption('Waitlisted? Keep trying, or secure the spot', 1200);
      await d.click(opt.getByText('Secure', { exact: true }).first(), 800);
      await d.sleep(1500);
      await d.caption('Full? Move on, or retry once at the end', 1200);
      await d.click(opt.getByText('Retry once', { exact: true }).first(), 800);
      await d.sleep(1800);

      await d.caption('Tick off the checklist', 1000);
      await d.click(
        opt.getByRole('checkbox', { name: /Added all your courses/ }),
        900,
      );
      await d.sleep(500);
      await d.click(opt.getByRole('checkbox', { name: /Set a reminder/ }), 700);
      await d.sleep(900);

      await d.caption('Then rehearse with a dry run. Nothing is saved', 1500);
      await d.click(opt.getByRole('button', { name: 'Try a dry run' }), 900);
      await d.sleep(1600);
      await d.click(side.locator('section[aria-label="Next up"] h2'), 800);
      await d.caption(null, 200);
      for (let i = 0; i < 6 && (await d.remaining()); i++) {
        await d.keys(['r', 'w', 'f'][i % 3], 700);
      }
      await d.sleep(1200);
      await d.click(
        side.getByRole('button', { name: /Leave dry run/ }).first(),
        800,
      );
      await d.stage('panel', false);
      await d.sleep(1200);
      await d.caption('Ready for registration day', 2400);
      await d.caption(null, 400);
      await d.card(
        'Registration Copilot',
        'Set it up once. Be ready when registration opens.',
      );
      await d.sleep(3000);
    },
  },

  registration: {
    kind: 'mp4',
    needs: 'ready',
    about: 'Video: registration day on a fake registration site',
    async run(d) {
      const { opt } = d;
      await d.sleep(1500);
      await d.stage('card', false);
      await d.sleep(700);
      await d.caption('Registration day', 1500);
      await d.click(
        opt.getByRole('button', { name: 'Start run' }).first(),
        900,
      );
      await d.sleep(1200);
      await d.caption(null, 200);
      await d.openTab('reg');
      await d.sleep(700);

      // Start slow: three courses, 1.5 s between each step.
      await d.caption(
        'Copy, paste, submit, answer. All with global shortcuts',
        1800,
      );
      for (let row = 1; row <= 3; row++) {
        await d.runRow(row, { gap: 1500, click: row === 1, copy: row === 1 });
        if (row === 1) await d.caption(null, 200);
      }

      // Then power through the rest of the list: 0.5 s per step.
      await d.stage('caption', 'Now the whole list');
      for (let row = 4; row <= 10 && (await d.remaining()); row++) {
        await d.runRow(row, { gap: 500 });
        if (row === 5) await d.stage('caption', null);
      }
      await d.sleep(800);
      await d.caption(
        'A clear summary of what registered and what to chase',
        3000,
      );
      await d.caption(null, 400);
      await d.card(
        'Registration Copilot',
        'Plan it. Rehearse it. Win registration day.',
      );
      await d.sleep(3000);
    },
  },

  autocopy: {
    kind: 'gif',
    needs: 'running',
    about: 'GIF: the next CRN is copied for you',
    async run(d) {
      await d.caption(
        'Auto-copy: the next CRN is already on your clipboard',
        1800,
      );
      await d.registerOne(1, { copy: true });
      await d.caption('No copy click needed from here on', 1200);
      await d.registerOne(2, { fast: true });
      await d.sleep(1200);
    },
  },

  decisions: {
    kind: 'gif',
    needs: 'running',
    about: 'GIF: each answer decides what the panel does next',
    async run(d) {
      const press = async (name, text, ms = 2300) => {
        await d.click(
          d.side.getByRole('button', { name: new RegExp(`^${name}`) }).first(),
          700,
        );
        await d.caption(text, ms);
      };
      await d.sleep(800);
      await press(
        'Full',
        'Full: this course is tried once more after the rest',
      );
      await press('Waitlisted', 'Waitlisted: keep the spot and move on');
      await press('Registered', 'Registered: counts toward its requirement');
      await press('Registered', 'Requirement met: the other options drop out');
      await d.sleep(600);
    },
  },

  'global-shortcuts': {
    kind: 'gif',
    needs: 'running',
    about: 'GIF: answer from any tab with Chrome-wide shortcuts',
    async run(d) {
      await d.caption(
        'Global shortcuts: no need to open or click the panel',
        2200,
      );
      await d.caption(null, 200);
      await d.registerWithShortcuts(1, { copy: true });
      await d.caption(
        'They work from any tab, even with the panel closed',
        1800,
      );
      await d.caption(null, 200);
      await d.registerWithShortcuts(2);
      await d.registerWithShortcuts(3);
      await d.registerWithShortcuts(4);
      await d.sleep(700);
    },
  },

  keyboard: {
    kind: 'gif',
    needs: 'running',
    about: 'GIF: answer with R, W, F and undo with U',
    async run(d) {
      await d.click(d.side.locator('section[aria-label="Next up"] h2'), 700);
      await d.caption('R registered · W waitlisted · F full', 1000);
      await d.keys(['r', 'w', 'f'], 1100);
      await d.caption('Made a mistake? U undoes it', 900);
      await d.keys(['u'], 1500);
      await d.keys(['r'], 1300);
      await d.sleep(600);
    },
  },

  rules: {
    kind: 'gif',
    needs: 'ready',
    about: 'GIF: click a course to set its rules',
    async run(d) {
      const { opt } = d;
      await d.sleep(500);
      await d.click(opt.getByRole('button', { name: 'Open' }), 800);
      await d.sleep(500);
      await d.caption('Click a course to set its rules', 1200);
      await d.clickBeside(
        opt.getByText('21003', { exact: true }).first(),
        60,
        900,
      );
      await d.sleep(800);
      await d.click(opt.getByText('Secure', { exact: true }).first(), 700);
      await d.sleep(1300);
      await d.click(opt.getByText('Retry once', { exact: true }).first(), 700);
      await d.caption('Waitlist behavior, full behavior, what to drop', 2400);
    },
  },

  dryrun: {
    kind: 'gif',
    needs: 'ready',
    about: 'GIF: rehearse the whole list first',
    async run(d) {
      const { opt, side } = d;
      await d.sleep(500);
      await d.click(opt.getByRole('button', { name: 'Open' }), 800);
      await d.sleep(500);
      await d.caption('Rehearse first with a dry run', 1000);
      await d.click(opt.getByRole('button', { name: 'Run it again' }), 800);
      await d.sleep(1400);
      await d.click(side.locator('section[aria-label="Next up"] h2'), 700);
      await d.caption('Practice only. Nothing is saved', 800);
      await d.keys(['r', 'w', 'f', 'r'], 700);
      await d.sleep(800);
    },
  },

  summary: {
    kind: 'gif',
    needs: 'running',
    about: 'GIF: the end-of-run summary',
    async run(d) {
      await d.click(d.side.locator('section[aria-label="Next up"] h2'), 600);
      const keys = ['r', 'w', 'r', 'f', 'r', 'r', 'w', 'r'];
      for (let i = 0; i < 40 && (await d.remaining()); i++) {
        await d.page.keyboard.press(keys[i % keys.length]);
        await d.sleep(260);
      }
      await d.sleep(700);
      await d.caption('Run summary: what registered, what to chase', 3200);
    },
  },

  main: {
    kind: 'stills',
    needs: 'running',
    about: 'PNG: the main product image (docs/store/main.png)',
    async run(d) {
      await d.sleep(800);
      await d.stage('tab', 'reg');
      await d.stage('panel', true);
      await d.sleep(1200);
      for (let row = 1; row <= 6; row++) {
        await d.runRow(row, { gap: 120, click: row === 1, copy: row === 1 });
      }
      await d.stage('keys', null);
      await d.stage('caption', null);
      await d.moveTo(760, 560, 500);
      await d.sleep(600);
      await d.snap('main', 1600, 900);
    },
  },

  store: {
    kind: 'stills',
    needs: 'ready',
    entry: 'store.html',
    about: 'PNGs: Chrome Web Store screenshots (5), small tile, marquee',
    async run(d) {
      const { page, opt, side } = d;
      const chips = [
        'Auto-copy',
        'Global shortcuts',
        'Rules & groups',
        'Dry run',
        'Run summary',
        '100% local',
      ];
      // One real browser window on the right of a 1280 x 800 screenshot.
      const win = { left: 496, top: 50, width: 728, height: 654 };
      const bodyH = win.height - 38;
      const pane = (id, src, nw, scale) => ({
        id,
        src,
        nw,
        scale,
        nh: Math.round(bodyH / scale),
      });
      const shot = (n, kicker, title, sub, bullets, panes, url) => ({
        layout: 'shot',
        w: 1280,
        h: 800,
        n,
        kicker,
        title,
        sub,
        bullets,
        chips,
        win,
        panes,
        url,
      });
      const compose = async (spec) => {
        await page.setViewportSize({ width: spec.w, height: spec.h });
        await page.evaluate((s) => window.store.compose(s), spec);
        await d.sleep(1100);
      };
      const beside = async (loc, dx = 60) => {
        await loc.scrollIntoViewIfNeeded();
        const b = await loc.boundingBox();
        await page.mouse.click(b.x + b.width + dx, b.y + b.height / 2);
        await d.sleep(700);
      };
      const OPTIONS = 'Registration Copilot';

      // 1. Plan
      const plan = shot(
        1,
        'Plan',
        'Plan every course before registration opens',
        'One ranked list per registration window, ready the night before.',
        [
          ['Rank your courses', 'in the order you want to try them'],
          ['Save the CRN, course code and title', 'for every section'],
          ['Drag to reorder', 'and add a course in seconds with Q'],
          ['A checklist', 'so nothing is forgotten before the big day'],
          ['Try it instantly', 'with one click of sample data'],
        ],
        [pane('options', 'options.html', 905, 0.8)],
        OPTIONS,
      );
      await compose(plan);
      await opt.getByRole('button', { name: 'Open' }).click();
      await d.sleep(900);
      await d.scrollOptions(330);
      await d.sleep(900);
      await d.snap('screenshot-1-plan', 1280, 800);

      // 2. Rules
      const rules = shot(
        2,
        'Rules',
        'Decide what happens after every answer',
        'Set it once. The extension applies it on registration day.',
        [
          ['Registered:', 'drop the backups you no longer need'],
          ['Waitlisted:', 'keep trying, or secure the spot'],
          ['Full:', 'move on, or retry once at the end'],
          ['Groups:', 'need 2 of 4? Extras drop out when it is met'],
          ['Colors and badges', 'show each rule at a glance'],
        ],
        [pane('options', 'options.html', 905, 0.8)],
        OPTIONS,
      );
      await compose(rules);
      await opt.getByRole('button', { name: 'Open' }).click();
      await d.sleep(900);
      await beside(opt.getByText('21003', { exact: true }).first());
      await opt.getByText('Secure', { exact: true }).first().click();
      await d.sleep(500);
      await opt.getByText('Retry once', { exact: true }).first().click();
      await d.sleep(900);
      await d.snap('screenshot-2-rules', 1280, 800);

      // 3. Dry run
      const dry = shot(
        3,
        'Rehearse',
        'Practice with a dry run first',
        'Walk through the whole list with no risk and no mistakes saved.',
        [
          ['Answer R, W or F', 'and watch your rules play out'],
          ['Nothing is saved', 'and nothing is sent anywhere'],
          ['Spot mistakes', 'in your rules before they cost you a seat'],
          ['Press U', 'to undo any answer'],
          ['Run it again', 'as many times as you like'],
        ],
        [
          pane('options', 'options.html', 640, 0.6),
          { ...pane('side', 'sidepanel.html', 400, 0.8) },
        ],
        OPTIONS,
      );
      await compose(dry);
      await opt.getByRole('button', { name: 'Open' }).click();
      await d.sleep(700);
      await opt
        .getByRole('button', { name: /Run it again|Try a dry run/ })
        .click();
      await d.sleep(1500);
      await side.locator('section[aria-label="Next up"] h2').click();
      for (const k of ['r', 'w', 'f']) {
        await page.keyboard.press(k);
        await d.sleep(450);
      }
      await d.sleep(600);
      await d.snap('screenshot-3-dry-run', 1280, 800);
      // Finish the rehearsal so the real run is allowed to start.
      for (let i = 0; i < 60 && (await d.remaining()); i++) {
        await page.keyboard.press('r');
        await d.sleep(150);
      }
      await side
        .getByText(/finished/i)
        .first()
        .waitFor({ timeout: 15000 });
      await side
        .getByRole('button', { name: /Leave dry run/ })
        .first()
        .click();
      await d.sleep(800);

      // Start the real run for the rest of the images.
      await compose(plan);
      await opt.getByRole('button', { name: 'Start run' }).first().click();
      await d.sleep(1500);

      // 4. Registration day
      const live = shot(
        4,
        'Register',
        'Be fast on registration day',
        'The next CRN is always ready to paste. Answer with one key.',
        [
          ['Auto-copy', 'puts the next CRN on your clipboard'],
          ['Paste, submit, answer', 'then the next one is ready'],
          ['Global shortcuts', 'work from any tab: Alt+Shift+C / R / W / F'],
          ['The toolbar badge', 'counts the courses you have left'],
          ['Full courses', 'come back around automatically'],
        ],
        [
          pane('reg', 'registration.html', 560, 0.72),
          pane('side', 'sidepanel.html', 400, 0.8),
        ],
        'registration.example.edu/add-drop',
      );
      await compose(live);
      for (let row = 1; row <= 3; row++) {
        await d.runRow(row, { gap: 450, click: row === 1, copy: row === 1 });
      }
      const crn = await d.nextCrn();
      await page.keyboard.insertText(crn);
      await d.sleep(200);
      await page.keyboard.press('Enter');
      await d.sleep(700);
      const status = await d.reg.locator('tbody tr').nth(3).textContent();
      const [command, letter] = /Registered/.test(status ?? '')
        ? ['mark-registered', 'R']
        : /Waitlisted/.test(status ?? '')
          ? ['mark-waitlisted', 'W']
          : ['mark-full', 'F'];
      await d.stage('keys', ['Alt', 'Shift', letter], true);
      await d.sw.evaluate(
        (n) => chrome.commands.onCommand.dispatch(n),
        command,
      );
      await d.sleep(500);
      await d.syncBadge();
      await d.sleep(500);
      await d.snap('screenshot-4-registration-day', 1280, 800);
      await d.stage('keys', null);

      // Small promo tile: 440 x 280
      await compose({
        layout: 'tile',
        w: 440,
        h: 280,
        sub: 'Plan it. Rehearse it. Run registration day.',
        chips: ['Auto-copy', 'Rules', 'Dry run', 'Shortcuts'],
        win: { left: 262, top: 64, width: 178, height: 230 },
        note: 'Copies each CRN, applies your rules and works from any tab.',
        panes: [pane('side', 'sidepanel.html', 400, 0.5)],
      });
      await d.snap('promo-small-440x280', 440, 280);

      // Marquee promo tile: 1400 x 560
      const mb = 540 - 38;
      await compose({
        layout: 'marquee',
        w: 1400,
        h: 560,
        title: 'Your registration plan, ready the moment seats open',
        sub: 'A decision tree for competitive classes, built into Chrome. It never automates your school’s site.',
        features: [
          ['Auto-copy', 'The next CRN is on your clipboard.'],
          ['Global shortcuts', 'Answer from any tab, no clicking.'],
          ['Rules & groups', 'Registered, waitlisted, full: decided.'],
          ['Dry run', 'Rehearse the whole list first.'],
          ['Run summary', 'What to keep and what to drop.'],
          ['100% local', 'No account, no tracking.'],
        ],
        win: { left: 716, top: 40, width: 628, height: 540 },
        panes: [
          {
            id: 'options',
            src: 'options.html',
            nw: 760,
            scale: 0.5,
            nh: Math.round(mb / 0.5),
          },
          {
            id: 'side',
            src: 'sidepanel.html',
            nw: 400,
            scale: 0.62,
            nh: Math.round(mb / 0.62),
          },
        ],
        url: OPTIONS,
      });
      await opt
        .getByRole('button', { name: /Open|Resume run/ })
        .first()
        .click();
      await d.sleep(900);
      await d.scrollOptions(260);
      await d.sleep(800);
      await d.snap('promo-marquee-1400x560', 1400, 560);

      // 5. Summary and privacy
      const done = shot(
        5,
        'Review',
        'Know exactly what to do next',
        'A clear summary the moment your list is finished.',
        [
          ['What you are registered for', 'and what is waitlisted'],
          ['Waitlists you can drop', 'now that a better spot is secure'],
          ['Full courses to chase', 'while seats may still open'],
          ['Backup and restore', 'your plans as a file'],
          ['100% local', 'no account, no tracking, nothing leaves your device'],
        ],
        [
          pane('options', 'options.html', 640, 0.6),
          pane('side', 'sidepanel.html', 400, 0.8),
        ],
        OPTIONS,
      );
      await compose(done);
      await side.locator('section[aria-label="Next up"] h2').click();
      const answers = ['r', 'w', 'r', 'f', 'r', 'r', 'w', 'r'];
      for (let i = 0; i < 40 && (await d.remaining()); i++) {
        await page.keyboard.press(answers[i % answers.length]);
        await d.sleep(250);
      }
      await d.sleep(1200);
      await d.snap('screenshot-5-summary', 1280, 800);
    },
  },
};

// ---------------------------------------------------------------- the runner

const STORE_OUT = resolve('docs/store');

async function film(name, clip, work) {
  const ext = join(work, 'ext');
  const profile = join(work, 'profile');
  const framesDir = join(work, 'frames');
  mkdirSync(framesDir);
  cpSync(resolve('.output/chrome-mv3'), ext, { recursive: true });
  for (const f of [
    'demo/media/stage.html',
    'demo/media/stage.js',
    'demo/media/store.html',
    'demo/media/store.js',
    'demo/mock-registration/registration.html',
    'demo/mock-registration/registration.js',
  ]) {
    copyFileSync(resolve(f), join(ext, basename(f)));
  }
  // The same fonts the app uses, for the text around the real pages.
  const fonts = resolve('node_modules/@fontsource-variable');
  copyFileSync(
    join(fonts, 'inter/files/inter-latin-wght-normal.woff2'),
    join(ext, 'inter.woff2'),
  );
  copyFileSync(
    join(fonts, 'space-grotesk/files/space-grotesk-latin-wght-normal.woff2'),
    join(ext, 'grotesk.woff2'),
  );

  if (clip.needs !== 'fresh') {
    const ctx = await launch(profile, ext);
    await prepareReady(ctx, await extensionId(ctx));
    await ctx.close();
  }

  const ctx = await launch(profile, ext);
  const id = await extensionId(ctx);
  const page = await ctx.newPage();
  const titled = clip.kind === 'mp4';
  const stills = clip.kind === 'stills';
  await page.goto(
    `chrome-extension://${id}/${clip.entry ?? `stage.html${titled ? '' : '?card=0'}`}`,
  );
  await page.waitForTimeout(1500);
  // Always the live service worker (it may have restarted since launch).
  const sw = {
    evaluate: (fn, arg) => ctx.serviceWorkers()[0].evaluate(fn, arg),
  };
  const d = director(page, sw);

  if (clip.needs === 'running') {
    await d.opt.getByRole('button', { name: 'Start run' }).first().click();
    await page.waitForTimeout(1200);
    await d.stage('tab', 'reg');
    await page.waitForTimeout(600);
  }

  if (stills) {
    // Stills: no recording, just named screenshots at exact pixel sizes.
    const raws = [];
    d.snap = async (file, w, h) => {
      await page.setViewportSize({ width: w, height: h });
      await sleep(300);
      const raw = join(work, `${file}.raw.png`);
      await page.screenshot({
        path: raw,
        clip: { x: 0, y: 0, width: w, height: h },
      });
      raws.push([file, raw]);
    };
    await clip.run(d);
    await ctx.close();
    mkdirSync(STORE_OUT, { recursive: true });
    for (const [file, raw] of raws) {
      // The Web Store wants 24-bit PNGs: no alpha channel.
      const out = join(STORE_OUT, `${file}.png`);
      execFileSync(
        FFMPEG,
        ['-y', '-v', 'error', '-i', raw, '-pix_fmt', 'rgb24', out],
        { stdio: 'inherit' },
      );
      console.log(`  wrote ${out}`);
    }
    return;
  }

  const cdp = await ctx.newCDPSession(page);
  const shots = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const n = String(shots.length).padStart(6, '0');
    writeFileSync(join(framesDir, `${n}.jpg`), Buffer.from(data, 'base64'));
    shots.push({ n, t: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92 });
  await clip.run(d);
  await cdp.send('Page.stopScreencast');
  await ctx.close();

  encode(name, clip.kind, shots, framesDir, work);
}

function encode(name, kind, shots, framesDir, work) {
  // Frames arrive only when the screen changes, so each is held until the next.
  const lines = [];
  shots.forEach((s, i) => {
    const next = shots[i + 1];
    const dur = next ? Math.max(next.t - s.t, 0.001) : 1;
    lines.push(
      `file '${join(framesDir, `${s.n}.jpg`)}'`,
      `duration ${dur.toFixed(4)}`,
    );
  });
  lines.push(`file '${join(framesDir, `${shots.at(-1).n}.jpg`)}'`);
  const list = join(work, 'frames.txt');
  writeFileSync(list, lines.join('\n'));
  const input = ['-f', 'concat', '-safe', '0', '-i', list];
  const out = join(OUT, `${name}.${kind}`);
  const args =
    kind === 'mp4'
      ? [
          '-vf',
          'fps=30,format=yuv420p',
          '-c:v',
          'libx264',
          '-crf',
          '20',
          '-preset',
          'slow',
          '-movflags',
          '+faststart',
        ]
      : [
          '-vf',
          'fps=12,scale=880:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
          '-loop',
          '0',
        ];
  execFileSync(FFMPEG, ['-y', '-v', 'error', ...input, ...args, out], {
    stdio: 'inherit',
  });
  console.log(`  wrote ${out}`);
}

// ----------------------------------------------------------------------- main

const wanted = process.argv.slice(2);
if (wanted.length === 0 || wanted[0] === 'list') {
  console.log('Usage: pnpm demo <clip...> | all\n');
  for (const [n, c] of Object.entries(clips))
    console.log(`  ${n.padEnd(14)}${c.about}`);
  process.exit(0);
}
const names = wanted[0] === 'all' ? Object.keys(clips) : wanted;
for (const n of names) {
  if (!clips[n]) {
    console.error(`Unknown clip "${n}". Run: pnpm demo list`);
    process.exit(1);
  }
}
if (!existsSync(resolve('.output/chrome-mv3'))) {
  console.error('No build found. Run: pnpm build');
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
for (const n of names) {
  console.log(`Filming ${n}...`);
  const work = mkdtempSync(join(tmpdir(), `rc-film-${n}-`));
  try {
    await film(n, clips[n], work);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

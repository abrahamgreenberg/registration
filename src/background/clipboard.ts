import { browser } from 'wxt/browser';

export type ClipboardDeps = {
  /** The service worker's own clipboard, if it has one. */
  writeText: ((text: string) => Promise<void>) | null;
  hasOffscreen(): Promise<boolean>;
  createOffscreen(): Promise<void>;
  /** Resolves to the offscreen page's reply. */
  sendToOffscreen(message: {
    target: 'offscreen';
    type: 'copy';
    text: string;
  }): Promise<{ ok: boolean } | undefined>;
  delay(ms: number): Promise<void>;
};

const SEND_ATTEMPTS = 3;
const SEND_DELAY_MS = 50;

/** Builds copyText on top of the given browser pieces. */
export function createCopyText(deps: ClipboardDeps) {
  // One document is created at a time, however many copies ask for it.
  let creating: Promise<void> | null = null;

  function ensureOffscreen(): Promise<void> {
    if (creating) return creating;
    const work = (async () => {
      if (await deps.hasOffscreen()) return;
      try {
        await deps.createOffscreen();
      } catch (e) {
        // Another context may have created it a moment ago.
        if (!(await deps.hasOffscreen())) throw e;
      }
    })();
    creating = work.finally(() => {
      creating = null;
    });
    return creating;
  }

  async function viaServiceWorker(text: string): Promise<boolean> {
    if (!deps.writeText) return false;
    try {
      await deps.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function viaOffscreen(text: string): Promise<boolean> {
    try {
      await ensureOffscreen();
      // The page may still be starting up, so try a few times.
      for (let attempt = 1; attempt <= SEND_ATTEMPTS; attempt++) {
        try {
          const reply = await deps.sendToOffscreen({
            target: 'offscreen',
            type: 'copy',
            text,
          });
          if (reply) return reply.ok === true;
        } catch {
          // no listener yet
        }
        if (attempt < SEND_ATTEMPTS) await deps.delay(SEND_DELAY_MS);
      }
      return false;
    } catch {
      return false;
    }
  }

  /** True if the text reached the clipboard. Never throws. */
  return async function copyText(text: string): Promise<boolean> {
    if (await viaServiceWorker(text)) return true;
    return viaOffscreen(text);
  };
}

const OFFSCREEN_URL = 'offscreen.html';

/** The real thing, wired to the extension APIs. */
export const copyText = createCopyText({
  writeText:
    typeof navigator !== 'undefined' && navigator.clipboard
      ? (text) => navigator.clipboard.writeText(text)
      : null,
  async hasOffscreen() {
    const filter = {
      contextTypes: ['OFFSCREEN_DOCUMENT'],
    } as Parameters<typeof browser.runtime.getContexts>[0];
    const contexts = await browser.runtime.getContexts(filter);
    return contexts.length > 0;
  },
  async createOffscreen() {
    await browser.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['CLIPBOARD'],
      justification: 'Copy the next CRN to the clipboard',
    } as Parameters<typeof browser.offscreen.createDocument>[0]);
  },
  sendToOffscreen: (message) => browser.runtime.sendMessage(message),
  delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

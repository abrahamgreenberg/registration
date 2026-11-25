import { browser } from 'wxt/browser';
import { copyViaTextarea } from './copyViaTextarea';

// Copies the one string the service worker sends, and nothing else. Messages
// meant for anyone else are ignored.
browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== 'offscreen') return;
  if (message.type === 'copy' && typeof message.text === 'string') {
    sendResponse({ ok: copyViaTextarea(document, message.text) });
  } else {
    sendResponse({ ok: false });
  }
});

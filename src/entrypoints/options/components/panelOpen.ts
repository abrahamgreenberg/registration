import { browser } from 'wxt/browser';

// The side panel must open in the same click, before any await, so the window
// id is looked up once when the page loads.
let windowId: number | undefined;
let lookedUp = false;

export function primeWindowId() {
  if (lookedUp) return;
  lookedUp = true;
  browser.windows.getCurrent().then(
    (w) => {
      windowId = w.id;
    },
    () => {
      lookedUp = false;
    },
  );
}

/** Opens the side panel; call it as the first statement of a click handler. */
export function openPanel(): Promise<void> | null {
  return windowId === undefined ? null : browser.sidePanel.open({ windowId });
}

import { createCommandHandler } from '../background/commands';
import { badgeEffects } from '../background/effects';
import { createHandlers } from '../background/handlers';
import { onMessage } from '../messaging/protocol';

export default defineBackground(() => {
  browser.action.onClicked.addListener(() => {
    browser.runtime.openOptionsPage();
  });

  const handlers = createHandlers({
    now: () => Date.now(),
    effects: badgeEffects.effects,
  });

  onMessage('startRun', ({ data }) => handlers.startRun(data));
  onMessage('applyOutcome', ({ data }) => handlers.applyOutcome(data));
  onMessage('undo', () => handlers.undo());
  onMessage('copyNext', () => handlers.copyNext());
  onMessage('setAutoCopy', ({ data }) => handlers.setAutoCopy(data));
  onMessage('endRun', () => handlers.endRun());
  onMessage('discardRun', ({ data }) => handlers.discardRun(data));
  onMessage('startDryRun', ({ data }) => handlers.startDryRun(data));
  onMessage('endDryRun', () => handlers.endDryRun());

  // Registered at the top level so a stopped worker wakes for a shortcut.
  const onCommand = createCommandHandler(handlers, badgeEffects);
  browser.commands.onCommand.addListener((name) => {
    onCommand(name).catch((e) => console.warn('Command failed', e));
  });

  // Rewrite the badge from storage whenever the worker starts.
  const refresh = () =>
    badgeEffects
      .refresh()
      .catch((e) => console.warn('Badge refresh failed', e));
  browser.runtime.onInstalled.addListener(refresh);
  browser.runtime.onStartup.addListener(refresh);
  refresh();
});

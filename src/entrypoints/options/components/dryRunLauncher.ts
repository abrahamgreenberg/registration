import { sendMessage } from '../../../messaging/protocol';
import { friendlyMessage } from '../../../ui/runView';
import { openPanel } from './panelOpen';

/**
 * Starts a dry run (a practice run kept only in memory) and opens the side
 * panel on it. Call it as the first statement of a click handler, so the panel
 * may open. Rejects with an Error that says what went wrong.
 */
export function startDryRun(cycleId: string): Promise<void> {
  const opened = openPanel();
  return (async () => {
    let result: Awaited<ReturnType<typeof sendMessage<'startDryRun'>>>;
    try {
      result = await sendMessage('startDryRun', { cycleId });
    } catch {
      throw new Error(
        "Can't reach the extension. Reload it from chrome://extensions.",
      );
    }
    if (!result.ok) throw new Error(friendlyMessage(result));
    if (opened === null) {
      throw new Error("Couldn't open the panel. Try clicking again.");
    }
    await opened;
  })();
}

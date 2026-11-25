import type { ActionResult } from '../messaging/protocol';
import { commandToAction } from './commandMap';
import type { Handlers } from './handlers';

export type Flashes = {
  flashOutcome(letter: string): Promise<void>;
  flashCopyFailed(): Promise<void>;
  flashNoRun(): Promise<void>;
};

/**
 * Turns a keyboard command into the same action the panel would send.
 * Commands need no user gesture and never carry an expectedAttemptId.
 */
export function createCommandHandler(handlers: Handlers, flashes: Flashes) {
  return async function onCommand(name: string): Promise<void> {
    const action = commandToAction(name);
    if (!action) return;

    let result: ActionResult;
    if (action.type === 'copyNext') {
      result = await handlers.copyNext();
    } else {
      result = await handlers.applyOutcome({ outcome: action.outcome });
    }

    if (result.code === 'no_active_run') {
      await flashes.flashNoRun();
      return;
    }
    if (result.copied === false) {
      await flashes.flashCopyFailed();
      return;
    }
    if (action.type === 'applyOutcome' && result.code === 'applied') {
      await flashes.flashOutcome(action.outcome);
    }
  };
}

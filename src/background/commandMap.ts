import type { Outcome } from '../core/engine';

export type CommandAction =
  | { type: 'copyNext' }
  | { type: 'applyOutcome'; outcome: Outcome };

/**
 * The global shortcuts. They never pass expectedAttemptId: they apply to
 * whatever is next up when the handler runs.
 */
export function commandToAction(name: string): CommandAction | null {
  switch (name) {
    case 'copy-next':
      return { type: 'copyNext' };
    case 'mark-registered':
      return { type: 'applyOutcome', outcome: 'R' };
    case 'mark-waitlisted':
      return { type: 'applyOutcome', outcome: 'W' };
    case 'mark-full':
      return { type: 'applyOutcome', outcome: 'F' };
    default:
      return null;
  }
}

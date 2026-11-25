import { describe, expect, it } from 'vitest';
import { commandToAction } from '../commandMap';

describe('commandToAction', () => {
  it.each([
    ['copy-next', { type: 'copyNext' }],
    ['mark-registered', { type: 'applyOutcome', outcome: 'R' }],
    ['mark-waitlisted', { type: 'applyOutcome', outcome: 'W' }],
    ['mark-full', { type: 'applyOutcome', outcome: 'F' }],
  ])('%s', (name, action) => {
    expect(commandToAction(name)).toEqual(action);
  });

  it('never carries expectedAttemptId', () => {
    for (const name of [
      'copy-next',
      'mark-registered',
      'mark-waitlisted',
      'mark-full',
    ]) {
      expect(commandToAction(name)).not.toHaveProperty('expectedAttemptId');
    }
  });

  it('returns null for anything else', () => {
    for (const name of ['', 'mark-skipped', 'Copy-Next', '_execute_action']) {
      expect(commandToAction(name)).toBeNull();
    }
  });
});

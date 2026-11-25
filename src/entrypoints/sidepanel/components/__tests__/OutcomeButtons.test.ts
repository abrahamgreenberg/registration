import { describe, expect, it } from 'vitest';
import { describeLine } from '../OutcomeButtons';

describe('describeLine', () => {
  it('drops the outcome name (it is on the button) and capitalises', () => {
    expect(describeLine('Registered: drops CS 102 and CS 103.')).toBe(
      'Drops CS 102 and CS 103.',
    );
    expect(describeLine('Skip: moves on and is not offered again.')).toBe(
      'Moves on and is not offered again.',
    );
    expect(describeLine('Waitlisted: counts as held.')).toBe('Counts as held.');
  });
  it('leaves a line without a name alone', () => {
    expect(describeLine('nothing else changes')).toBe('Nothing else changes');
  });
});

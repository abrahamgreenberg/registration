import { describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '../../messaging/protocol';
import { createCommandHandler } from '../commands';

const result = (over: Partial<ActionResult>): ActionResult => ({
  ok: true,
  code: 'applied',
  message: '',
  run: null,
  ...over,
});

function setup(outcome: Partial<ActionResult>) {
  const handlers = {
    copyNext: vi.fn(async () => result({ code: 'copied', ...outcome })),
    applyOutcome: vi.fn(async () => result(outcome)),
    // Not used by commands.
    startRun: vi.fn(),
    undo: vi.fn(),
    setAutoCopy: vi.fn(),
    endRun: vi.fn(),
    discardRun: vi.fn(),
  };
  const flashes = {
    flashOutcome: vi.fn(async () => {}),
    flashCopyFailed: vi.fn(async () => {}),
    flashNoRun: vi.fn(async () => {}),
  };
  return {
    handlers,
    flashes,
    onCommand: createCommandHandler(handlers as never, flashes),
  };
}

describe('command handler', () => {
  it('copy-next calls copyNext', async () => {
    const s = setup({});
    await s.onCommand('copy-next');
    expect(s.handlers.copyNext).toHaveBeenCalledTimes(1);
    expect(s.handlers.applyOutcome).not.toHaveBeenCalled();
    expect(s.flashes.flashOutcome).not.toHaveBeenCalled();
  });

  it.each([
    ['mark-registered', 'R'],
    ['mark-waitlisted', 'W'],
    ['mark-full', 'F'],
  ])(
    '%s applies %s with no expectedAttemptId and flashes the letter',
    async (name, letter) => {
      const s = setup({});
      await s.onCommand(name);
      expect(s.handlers.applyOutcome).toHaveBeenCalledWith({ outcome: letter });
      expect(s.flashes.flashOutcome).toHaveBeenCalledWith(letter);
    },
  );

  it('flashes a dash and does nothing else when there is no active run', async () => {
    const s = setup({ ok: false, code: 'no_active_run' });
    await s.onCommand('mark-registered');
    expect(s.flashes.flashNoRun).toHaveBeenCalledTimes(1);
    expect(s.flashes.flashOutcome).not.toHaveBeenCalled();
    expect(s.flashes.flashCopyFailed).not.toHaveBeenCalled();
  });

  it('flashes "!" when the copy failed', async () => {
    const s = setup({ copied: false });
    await s.onCommand('mark-registered');
    expect(s.flashes.flashCopyFailed).toHaveBeenCalledTimes(1);
    expect(s.flashes.flashOutcome).not.toHaveBeenCalled();
    const c = setup({ ok: false, code: 'error', copied: false });
    await c.onCommand('copy-next');
    expect(c.flashes.flashCopyFailed).toHaveBeenCalledTimes(1);
  });

  it('does not flash for a repeated press, a finished run or an unknown command', async () => {
    const dup = setup({ ok: false, code: 'ignored_duplicate' });
    await dup.onCommand('mark-full');
    const done = setup({ ok: false, code: 'finished' });
    await done.onCommand('mark-full');
    for (const s of [dup, done]) {
      expect(s.flashes.flashOutcome).not.toHaveBeenCalled();
      expect(s.flashes.flashNoRun).not.toHaveBeenCalled();
    }
    const other = setup({});
    await other.onCommand('something-else');
    expect(other.handlers.applyOutcome).not.toHaveBeenCalled();
    expect(other.handlers.copyNext).not.toHaveBeenCalled();
  });
});

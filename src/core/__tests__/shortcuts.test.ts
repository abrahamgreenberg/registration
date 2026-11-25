import { describe, expect, it } from 'vitest';
import { SHORTCUTS, shortcutRows } from '../shortcuts';

describe('shortcutRows', () => {
  it('lists the four shortcuts in a fixed order with the keys Chrome reports', () => {
    const rows = shortcutRows([
      { name: 'copy-next', shortcut: 'Alt+Shift+C' },
      { name: 'mark-full', shortcut: 'Alt+Shift+F' },
      { name: 'mark-registered', shortcut: 'Ctrl+Shift+1' },
      { name: 'mark-waitlisted', shortcut: 'Alt+Shift+W' },
    ]);
    expect(rows.map((r) => r.name)).toEqual(SHORTCUTS.map((s) => s.name));
    expect(rows.map((r) => r.keys)).toEqual([
      'Ctrl+Shift+1',
      'Alt+Shift+W',
      'Alt+Shift+F',
      'Alt+Shift+C',
    ]);
  });

  it('shows "not set" for a command with no key or one Chrome did not report', () => {
    const rows = shortcutRows([
      { name: 'mark-registered', shortcut: '' },
      { name: 'mark-full' },
      { name: 'some-other-command', shortcut: 'Alt+X' },
    ]);
    expect(rows.map((r) => r.keys)).toEqual([null, null, null, null]);
  });
});

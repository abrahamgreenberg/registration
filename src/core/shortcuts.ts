/** The global shortcuts, in the order they are shown. Names match the manifest. */
export const SHORTCUTS = [
  { name: 'mark-registered', label: 'Registered' },
  { name: 'mark-waitlisted', label: 'Waitlisted' },
  { name: 'mark-full', label: 'Full' },
  { name: 'copy-next', label: 'Copy next CRN' },
] as const;

export type ShortcutRow = {
  name: string;
  label: string;
  /** The key combination Chrome has for it now, or null when none is set. */
  keys: string | null;
};

/**
 * Pairs the commands Chrome reports with our labels. A command Chrome did not
 * report, or one with no key (another extension may hold it), is shown as
 * not set rather than left out.
 */
export function shortcutRows(
  commands: ReadonlyArray<{ name?: string; shortcut?: string }>,
): ShortcutRow[] {
  return SHORTCUTS.map(({ name, label }) => {
    const keys = commands.find((c) => c.name === name)?.shortcut?.trim();
    return { name, label, keys: keys ? keys : null };
  });
}

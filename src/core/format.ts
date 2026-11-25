import type { Cycle } from './schema';

// Pure text helpers for the backup screens.

const pad = (n: number) => String(n).padStart(2, '0');

/** "registration-copilot-backup-2026-11-24.json", from the local date. */
export function backupFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `registration-copilot-backup-${day}.json`;
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** "Saved 3 cycles and 41 courses." */
export function exportSummaryText(summary: {
  cycles: number;
  attempts: number;
}): string {
  return `Saved ${plural(summary.cycles, 'cycle')} and ${plural(summary.attempts, 'course')}.`;
}

const NAMES_SHOWN = 4;

/** "This file has 3 cycles and 41 courses: A, B, C." Names stop after four. */
export function importPreviewText(summary: {
  cycles: number;
  attempts: number;
  names: string[];
}): string {
  const head = `This file has ${plural(summary.cycles, 'cycle')} and ${plural(summary.attempts, 'course')}`;
  if (summary.names.length === 0) return `${head}.`;
  const shown = summary.names.slice(0, NAMES_SHOWN).join(', ');
  const more = summary.names.length - NAMES_SHOWN;
  return `${head}: ${shown}${more > 0 ? ` and ${more} more` : ''}.`;
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "3 days ago", "just now" (under a minute, or in the future), "never". */
export function relativeTime(then: number | null, now: number): string {
  if (then === null) return 'never';
  const seconds = Math.floor((now - then) / 1000);
  if (seconds < 60) return 'just now';
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (seconds >= size)
      return formatter.format(-Math.floor(seconds / size), unit);
  }
  return 'just now';
}

/** True when there is something to lose: a cycle with no backup, or newer than it. */
export function needsBackup(
  cycles: Pick<Cycle, 'updatedAt'>[],
  meta: { lastExportAt: number | null },
): boolean {
  if (cycles.length === 0) return false;
  if (meta.lastExportAt === null) return true;
  const last = meta.lastExportAt;
  return cycles.some((c) => c.updatedAt > last);
}

/** "1 cycle could not be read and was left out." */
export function unreadableText(count: number): string {
  return count === 1
    ? '1 cycle could not be read and was left out.'
    : `${count} cycles could not be read and were left out.`;
}

import { describe, expect, it } from 'vitest';
import {
  backupFileName,
  exportSummaryText,
  importPreviewText,
  needsBackup,
  plural,
  relativeTime,
  unreadableText,
} from '../format';

describe('backupFileName', () => {
  it('uses the local date', () => {
    expect(backupFileName(new Date(2026, 10, 24, 23, 59))).toBe(
      'registration-copilot-backup-2026-11-24.json',
    );
  });
  it('pads the month and day', () => {
    expect(backupFileName(new Date(2027, 0, 5, 0, 1))).toBe(
      'registration-copilot-backup-2027-01-05.json',
    );
  });
});

describe('plural', () => {
  it('adds an s except for one', () => {
    expect(plural(0, 'cycle')).toBe('0 cycles');
    expect(plural(1, 'cycle')).toBe('1 cycle');
    expect(plural(2, 'course')).toBe('2 courses');
  });
});

describe('exportSummaryText', () => {
  it('says how much was saved', () => {
    expect(exportSummaryText({ cycles: 3, attempts: 41 })).toBe(
      'Saved 3 cycles and 41 courses.',
    );
    expect(exportSummaryText({ cycles: 1, attempts: 1 })).toBe(
      'Saved 1 cycle and 1 course.',
    );
  });
});

describe('importPreviewText', () => {
  const names = ['Spring priority', 'Spring open', 'Fall plan'];
  it('lists up to four names', () => {
    expect(importPreviewText({ cycles: 3, attempts: 41, names })).toBe(
      'This file has 3 cycles and 41 courses: Spring priority, Spring open, Fall plan.',
    );
    expect(
      importPreviewText({
        cycles: 4,
        attempts: 8,
        names: [...names, 'Summer'],
      }),
    ).toBe(
      'This file has 4 cycles and 8 courses: Spring priority, Spring open, Fall plan, Summer.',
    );
  });
  it('stops after four and counts the rest', () => {
    const six = ['A', 'B', 'C', 'D', 'E', 'F'];
    expect(importPreviewText({ cycles: 6, attempts: 0, names: six })).toBe(
      'This file has 6 cycles and 0 courses: A, B, C, D and 2 more.',
    );
    expect(
      importPreviewText({
        cycles: 5,
        attempts: 1,
        names: [...six.slice(0, 5)],
      }),
    ).toBe('This file has 5 cycles and 1 course: A, B, C, D and 1 more.');
  });
  it('has no list for an empty file', () => {
    expect(importPreviewText({ cycles: 0, attempts: 0, names: [] })).toBe(
      'This file has 0 cycles and 0 courses.',
    );
  });
});

describe('relativeTime', () => {
  const NOW = new Date(2026, 10, 24, 12, 0, 0).getTime();
  const ago = (ms: number) => NOW - ms;
  const S = 1000;
  const H = 3600 * S;
  const D = 24 * H;

  it('is "never" with no time', () => {
    expect(relativeTime(null, NOW)).toBe('never');
  });
  it('is "just now" for under a minute, and for the future', () => {
    expect(relativeTime(ago(0), NOW)).toBe('just now');
    expect(relativeTime(ago(59 * S), NOW)).toBe('just now');
    expect(relativeTime(NOW + 5 * H, NOW)).toBe('just now');
  });
  it('counts minutes, hours and days', () => {
    expect(relativeTime(ago(5 * 60 * S), NOW)).toBe('5 minutes ago');
    expect(relativeTime(ago(3 * H), NOW)).toBe('3 hours ago');
    expect(relativeTime(ago(3 * D), NOW)).toBe('3 days ago');
    expect(relativeTime(ago(D), NOW)).toBe('yesterday');
  });
  it('moves up to weeks, months and years', () => {
    expect(relativeTime(ago(14 * D), NOW)).toBe('2 weeks ago');
    expect(relativeTime(ago(65 * D), NOW)).toBe('2 months ago');
    expect(relativeTime(ago(800 * D), NOW)).toBe('2 years ago');
  });
});

describe('needsBackup', () => {
  const cycle = (updatedAt: number) => ({ updatedAt });
  it('is false with no cycles, even if never backed up', () => {
    expect(needsBackup([], { lastExportAt: null })).toBe(false);
    expect(needsBackup([], { lastExportAt: 5 })).toBe(false);
  });
  it('is true when there are cycles and no backup yet', () => {
    expect(needsBackup([cycle(10)], { lastExportAt: null })).toBe(true);
  });
  it('is true when any cycle changed after the backup', () => {
    expect(needsBackup([cycle(10), cycle(30)], { lastExportAt: 20 })).toBe(
      true,
    );
  });
  it('is false when everything is older than the backup, or equal', () => {
    expect(needsBackup([cycle(10), cycle(20)], { lastExportAt: 20 })).toBe(
      false,
    );
    expect(needsBackup([cycle(10)], { lastExportAt: 99 })).toBe(false);
  });
});

describe('unreadableText', () => {
  it('says how many cycles were left out', () => {
    expect(unreadableText(1)).toBe(
      '1 cycle could not be read and was left out.',
    );
    expect(unreadableText(2)).toBe(
      '2 cycles could not be read and were left out.',
    );
  });
});

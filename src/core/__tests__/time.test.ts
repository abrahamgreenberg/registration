import { describe, expect, it } from 'vitest';
import { formatOpens, localInputToUtc, utcToLocalInput } from '../time';

const NY = 'America/New_York';

describe('localInputToUtc', () => {
  it('converts a winter time (EST, UTC-5)', () => {
    expect(localInputToUtc('2026-01-12', '07:00', NY)).toBe(
      '2026-01-12T12:00:00.000Z',
    );
  });
  it('converts a summer time (EDT, UTC-4)', () => {
    expect(localInputToUtc('2026-07-01', '07:00', NY)).toBe(
      '2026-07-01T11:00:00.000Z',
    );
  });
  it('handles UTC and a half-hour zone', () => {
    expect(localInputToUtc('2026-01-12', '07:00', 'UTC')).toBe(
      '2026-01-12T07:00:00.000Z',
    );
    expect(localInputToUtc('2026-01-12', '07:00', 'Asia/Kolkata')).toBe(
      '2026-01-12T01:30:00.000Z',
    );
  });

  describe('spring forward (New York, 2026-03-08, 02:00 -> 03:00)', () => {
    it('before the gap is EST', () => {
      expect(localInputToUtc('2026-03-08', '01:30', NY)).toBe(
        '2026-03-08T06:30:00.000Z',
      );
    });
    it('after the gap is EDT', () => {
      expect(localInputToUtc('2026-03-08', '03:30', NY)).toBe(
        '2026-03-08T07:30:00.000Z',
      );
    });
    it('a time inside the gap moves forward', () => {
      expect(localInputToUtc('2026-03-08', '02:30', NY)).toBe(
        '2026-03-08T07:30:00.000Z',
      );
    });
  });

  describe('fall back (New York, 2026-11-01, 02:00 -> 01:00)', () => {
    it('before the overlap is EDT', () => {
      expect(localInputToUtc('2026-11-01', '00:30', NY)).toBe(
        '2026-11-01T04:30:00.000Z',
      );
    });
    it('an ambiguous time uses the earlier instant', () => {
      expect(localInputToUtc('2026-11-01', '01:30', NY)).toBe(
        '2026-11-01T05:30:00.000Z',
      );
    });
    it('after the overlap is EST', () => {
      expect(localInputToUtc('2026-11-01', '02:30', NY)).toBe(
        '2026-11-01T07:30:00.000Z',
      );
    });
  });

  it('rejects malformed or impossible input', () => {
    expect(() => localInputToUtc('2026-13-01', '07:00', NY)).toThrow(
      RangeError,
    );
    expect(() => localInputToUtc('2026-02-30', '07:00', NY)).toThrow(
      RangeError,
    );
    expect(() => localInputToUtc('2026-01-12', '24:00', NY)).toThrow(
      RangeError,
    );
    expect(() => localInputToUtc('2026-1-12', '7:00', NY)).toThrow(RangeError);
    expect(() => localInputToUtc('', '', NY)).toThrow(RangeError);
  });
});

describe('utcToLocalInput', () => {
  it('converts back to wall-clock fields', () => {
    expect(utcToLocalInput('2026-01-12T12:00:00.000Z', NY)).toEqual({
      date: '2026-01-12',
      time: '07:00',
    });
    expect(utcToLocalInput('2026-07-01T11:00:00.000Z', NY)).toEqual({
      date: '2026-07-01',
      time: '07:00',
    });
  });
  it('crosses the date line correctly', () => {
    expect(utcToLocalInput('2026-01-12T02:00:00.000Z', NY)).toEqual({
      date: '2026-01-11',
      time: '21:00',
    });
  });
  it('renders midnight as 00:00, not 24:00', () => {
    expect(utcToLocalInput('2026-01-12T05:00:00.000Z', NY)).toEqual({
      date: '2026-01-12',
      time: '00:00',
    });
  });
  it('round-trips every 30 minutes across both DST days', () => {
    for (const date of ['2026-03-08', '2026-11-01']) {
      for (let h = 0; h < 24; h++) {
        for (const m of [0, 30]) {
          const time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
          const back = utcToLocalInput(localInputToUtc(date, time, NY), NY);
          const gap = date === '2026-03-08' && h === 2;
          if (gap) {
            expect(back).toEqual({
              date,
              time: `03:${String(m).padStart(2, '0')}`,
            });
          } else {
            expect(back).toEqual({ date, time });
          }
        }
      }
    }
  });
});

describe('formatOpens', () => {
  it('formats like Mon, Jan 12, 7:00 AM', () => {
    expect(formatOpens('2026-01-12T12:00:00.000Z', NY)).toBe(
      'Mon, Jan 12, 7:00 AM',
    );
  });
  it('uses the given zone and 12-hour clock', () => {
    expect(formatOpens('2026-07-01T23:05:00.000Z', NY)).toBe(
      'Wed, Jul 1, 7:05 PM',
    );
    expect(formatOpens('2026-01-12T12:00:00.000Z', 'UTC')).toBe(
      'Mon, Jan 12, 12:00 PM',
    );
  });
  it('uses plain ASCII spaces', () => {
    expect(formatOpens('2026-01-12T12:00:00.000Z', NY)).not.toMatch(
      /[^\x20-\x7e]/,
    );
  });
});

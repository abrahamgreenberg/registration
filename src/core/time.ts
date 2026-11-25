// Time zone math with Intl and Date only.

const formatters = new Map<string, Intl.DateTimeFormat>();

function wallClock(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

type Wall = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function wallParts(ms: number, timeZone: string): Wall {
  const out: Record<string, number> = {};
  for (const p of wallClock(timeZone).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  const need = (key: string): number => {
    const v = out[key];
    if (v === undefined) throw new RangeError(`Missing ${key} for ${timeZone}`);
    return v;
  };
  const hour = need('hour');
  return {
    year: need('year'),
    month: need('month'),
    day: need('day'),
    hour: hour === 24 ? 0 : hour,
    minute: need('minute'),
    second: need('second'),
  };
}

/** Offset of `timeZone` from UTC at instant `ms`, in milliseconds. */
function offsetAt(ms: number, timeZone: string): number {
  const w = wallParts(ms, timeZone);
  const asUtc = Date.UTC(
    w.year,
    w.month - 1,
    w.day,
    w.hour,
    w.minute,
    w.second,
  );
  return asUtc - Math.floor(ms / 1000) * 1000;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

/**
 * Converts a wall-clock date and time in `timeZone` to a UTC ISO string.
 * Nonexistent times (spring-forward gap) move forward by the gap; ambiguous
 * times (fall-back overlap) use the earlier instant.
 * Throws RangeError for malformed or impossible dates and unknown zones.
 */
export function localInputToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string,
): string {
  const d = DATE_RE.exec(dateStr);
  const t = TIME_RE.exec(timeStr);
  if (!d || !t)
    throw new RangeError(`Invalid date or time: ${dateStr} ${timeStr}`);
  const [year, month, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hour, minute] = [Number(t[1]), Number(t[2])];
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(guess);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    throw new RangeError(`Invalid date or time: ${dateStr} ${timeStr}`);
  }

  const o1 = offsetAt(guess, timeZone);
  const t1 = guess - o1;
  const o2 = offsetAt(t1, timeZone);
  if (o1 === o2) return new Date(t1).toISOString();
  const t2 = guess - o2;
  const o3 = offsetAt(t2, timeZone);
  // o3 === o2: a real time that changed offset. Otherwise it sits in a gap.
  return new Date(o3 === o2 ? t2 : t1).toISOString();
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function utcToLocalInput(
  iso: string,
  timeZone: string,
): { date: string; time: string } {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new RangeError(`Invalid instant: ${iso}`);
  const w = wallParts(ms, timeZone);
  return {
    date: `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`,
    time: `${pad(w.hour)}:${pad(w.minute)}`,
  };
}

/** e.g. 'Tue, Jan 12, 7:00 AM' (always en-US, plain spaces). */
export function formatOpens(iso: string, timeZone: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new RangeError(`Invalid instant: ${iso}`);
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(ms))) {
    parts[p.type] = p.value;
  }
  return `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
}

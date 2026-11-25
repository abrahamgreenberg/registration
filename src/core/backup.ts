import { z } from 'zod';
import { attemptLabel } from './describe';
import { Cycle, Plan, SCHEMA_VERSION } from './schema';

export const BACKUP_FORMAT = 'registration-copilot-backup';
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_NAME = 60;
const MAX_ERRORS = 5;

export const BackupFile = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.literal(1),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string().datetime(),
  cycles: z.array(z.object({ cycle: Cycle, plan: Plan })),
});

export type BackupFile = z.infer<typeof BackupFile>;
export type BackupEntry = BackupFile['cycles'][number];

export const NEWER_VERSION_MESSAGE =
  'This file was made by a newer version of Registration Copilot. Update the extension and try again.';

export function buildBackup(entries: BackupEntry[], now: Date): BackupFile {
  return {
    format: BACKUP_FORMAT,
    formatVersion: 1,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    cycles: entries.map(({ cycle, plan }) => ({ cycle, plan })),
  };
}

/** Pretty-printed JSON, 2-space indent, trailing newline. */
export function serializeBackup(file: BackupFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function summarizeBackup(file: BackupFile): {
  cycles: number;
  attempts: number;
  groups: number;
  names: string[];
} {
  return {
    cycles: file.cycles.length,
    attempts: file.cycles.reduce((n, e) => n + e.plan.attempts.length, 0),
    groups: file.cycles.reduce((n, e) => n + e.plan.groups.length, 0),
    names: file.cycles.map((e) => e.cycle.name),
  };
}

// ---------------------------------------------------------------- parsing

/** Size of the text as UTF-8 bytes. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4; // a surrogate pair is one 4-byte character
      i++;
    } else bytes += 3;
  }
  return bytes;
}

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** "Cycle 2 (Spring)": the cycle's position, and its name when it has one. */
function where(raw: unknown, index: number): string {
  const entry =
    isObject(raw) && Array.isArray(raw.cycles) ? raw.cycles[index] : undefined;
  const cycle = isObject(entry) ? entry.cycle : undefined;
  const name = isObject(cycle) ? cycle.name : undefined;
  return typeof name === 'string' && name.trim() !== ''
    ? `Cycle ${index + 1} (${name})`
    : `Cycle ${index + 1}`;
}

function field(obj: unknown, ...keys: Array<string | number>): unknown {
  let cur: unknown = obj;
  for (const key of keys) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
}

const FIELD_WORDS: Record<string, string> = {
  id: 'id',
  name: 'name',
  kind: 'kind',
  opensAt: 'opening time',
  timeZone: 'time zone',
  checklist: 'checklist',
  createdAt: 'creation time',
  updatedAt: 'update time',
};

/** One plain sentence for one problem Zod found inside a cycle entry. */
function describeProblem(
  path: Array<string | number>,
  issue: { code: string },
  entry: unknown,
): string {
  const [section, a, b, c] = path;

  if (section === 'cycle') {
    const key = String(a);
    if (key === 'name') return `the name must be 1 to ${MAX_NAME} characters`;
    if (key === 'kind') {
      return 'the kind must be priority, open, adddrop or custom';
    }
    if (key === 'opensAt')
      return 'the opening time is not a valid date and time';
    const word = FIELD_WORDS[key] ?? key;
    return `the ${word} is missing or not valid`;
  }

  if (section === 'plan') {
    if (a === 'cycleId') return 'its plan has no cycle id';
    if (a === 'attempts' && typeof b === 'number') {
      const crn = field(entry, 'plan', 'attempts', b, 'crn');
      const n = b + 1;
      switch (c) {
        case 'crn':
          return typeof crn === 'string'
            ? `CRN ${crn} is not 5 digits`
            : `course ${n} has no CRN`;
        case 'code':
          return `course ${n} has a course code that is not text of 20 characters or fewer`;
        case 'title':
          return `course ${n} has a title that is not text of 80 characters or fewer`;
        case 'note':
          return `course ${n} has a note that is not text of 200 characters or fewer`;
        case 'onWaitlisted':
          return `course ${n} has a waitlist rule that is not keep or secure`;
        case 'onFull':
          return `course ${n} has a full rule that is not next or retryOnce`;
        case 'groupId':
          return `course ${n} has a group that is not valid`;
        case 'id':
          return `course ${n} has no id`;
        default:
          return `course ${n} has a problem in its ${String(c ?? 'record')}`;
      }
    }
    if (a === 'attempts') return 'its courses are missing or not a list';
    if (a === 'groups' && typeof b === 'number') {
      const n = b + 1;
      if (c === 'name')
        return `group ${n} has a name that is not 1 to 40 characters`;
      if (c === 'need') {
        return `group ${n} has a need that is not a whole number of at least 1`;
      }
      return `group ${n} has a problem in its ${String(c ?? 'record')}`;
    }
    if (a === 'groups') return 'its groups are missing or not a list';
    return 'its plan is not valid';
  }

  if (issue.code === 'invalid_type')
    return 'it is missing its cycle or its plan';
  return 'it has a problem';
}

function describeIssue(
  issue: { code: string; path: PropertyKey[] },
  raw: unknown,
): string {
  const path = issue.path.filter(
    (p): p is string | number => typeof p === 'string' || typeof p === 'number',
  );
  if (path[0] === 'cycles' && typeof path[1] === 'number') {
    const entry = field(raw, 'cycles', path[1]);
    return `${where(raw, path[1])}: ${describeProblem(path.slice(2), issue, entry)}`;
  }
  if (path[0] === 'cycles')
    return 'The list of cycles is missing or not a list';
  if (path[0] === 'exportedAt')
    return 'The export date is missing or not valid';
  return `The file's ${String(path[0] ?? 'contents')} is missing or not valid`;
}

/** The checks Zod cannot make: ids that must point at something real. */
function crossChecks(file: BackupFile): string[] {
  const problems: string[] = [];
  const seenCycles = new Set<string>();
  file.cycles.forEach(({ cycle, plan }, i) => {
    const at = `Cycle ${i + 1} (${cycle.name})`;
    if (seenCycles.has(cycle.id))
      problems.push(`${at}: the same cycle appears twice`);
    seenCycles.add(cycle.id);
    if (plan.cycleId !== cycle.id) {
      problems.push(`${at}: its plan belongs to a different cycle`);
    }
    const groupIds = new Set(plan.groups.map((g) => g.id));
    const attemptIds = new Set<string>();
    for (const a of plan.attempts) {
      if (attemptIds.has(a.id)) {
        problems.push(`${at}: ${attemptLabel(a)} appears twice`);
      }
      attemptIds.add(a.id);
    }
    for (const a of plan.attempts) {
      if (a.groupId !== null && !groupIds.has(a.groupId)) {
        problems.push(
          `${at}: ${attemptLabel(a)} is in a group that is not in the plan`,
        );
      }
      for (const id of a.onRegistered.alsoRetire) {
        if (!attemptIds.has(id)) {
          problems.push(
            `${at}: ${attemptLabel(a)} lists a course to drop that is not in the plan`,
          );
        }
      }
    }
  });
  return problems;
}

/** At most five problems, then "and N more problems". */
function limited(problems: string[]): string[] {
  const unique = [...new Set(problems)];
  if (unique.length <= MAX_ERRORS) return unique;
  const more = unique.length - MAX_ERRORS;
  return [
    ...unique.slice(0, MAX_ERRORS),
    `and ${more} more ${more === 1 ? 'problem' : 'problems'}`,
  ];
}

export type ParseResult =
  | { ok: true; file: BackupFile }
  | { ok: false; errors: string[] };

export function parseBackup(text: string): ParseResult {
  const fail = (...errors: string[]): ParseResult => ({ ok: false, errors });

  // Characters are never more than bytes, so a long text is too big already.
  if (text.length > MAX_BACKUP_BYTES || utf8Length(text) > MAX_BACKUP_BYTES) {
    return fail('This file is too large to be a backup (over 5 MB)');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('This is not a valid backup file');
  }

  if (!isObject(raw) || raw.format !== BACKUP_FORMAT) {
    return fail('This is not a Registration Copilot backup file');
  }
  if (
    typeof raw.schemaVersion === 'number' &&
    raw.schemaVersion > SCHEMA_VERSION
  ) {
    return fail(NEWER_VERSION_MESSAGE);
  }

  const parsed = BackupFile.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: limited(
        parsed.error.issues.map((issue) => describeIssue(issue, raw)),
      ),
    };
  }
  const problems = crossChecks(parsed.data);
  if (problems.length > 0) return { ok: false, errors: limited(problems) };
  return { ok: true, file: parsed.data };
}

// ---------------------------------------------------------------- importing

export type ImportMode = 'copies' | 'replace';

export type ImportPlan = {
  writes: BackupEntry[];
  removeCycleIds: string[];
  /** How many cycles were renamed to avoid a clash. */
  renamed: number;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** "Name (imported)", then "Name (imported 2)", and so on; at most 60 characters. */
function uniqueName(name: string, taken: Set<string>): string {
  const free = (candidate: string) => !taken.has(candidate.toLowerCase());
  if (free(name)) return name;
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? ' (imported)' : ` (imported ${n})`;
    const candidate = `${name.slice(0, MAX_NAME - suffix.length).trimEnd()}${suffix}`;
    if (free(candidate)) return candidate;
  }
}

/**
 * Works out what an import would write, without writing anything.
 * 'copies' adds new cycles beside the existing ones; 'replace' swaps
 * everything for the file's contents (and is refused while a run is going).
 */
export function planImport(
  file: BackupFile,
  existing: { cycles: Cycle[]; hasRunInProgress: boolean },
  mode: ImportMode,
  now: number,
  newId: () => string,
): ({ ok: true } & ImportPlan) | { ok: false; error: 'run_in_progress' } {
  if (mode === 'replace') {
    if (existing.hasRunInProgress)
      return { ok: false, error: 'run_in_progress' };
    return {
      ok: true,
      writes: clone(file.cycles),
      removeCycleIds: existing.cycles.map((c) => c.id),
      renamed: 0,
    };
  }

  const taken = new Set(existing.cycles.map((c) => c.name.toLowerCase()));
  let renamed = 0;
  const writes = file.cycles.map(({ cycle, plan }): BackupEntry => {
    const cycleId = newId();
    const groupIds = new Map(plan.groups.map((g) => [g.id, newId()]));
    const attemptIds = new Map(plan.attempts.map((a) => [a.id, newId()]));
    const name = uniqueName(cycle.name, taken);
    if (name !== cycle.name) renamed++;
    taken.add(name.toLowerCase());
    return {
      cycle: {
        ...clone(cycle),
        id: cycleId,
        name,
        createdAt: now,
        updatedAt: now,
      },
      plan: {
        cycleId,
        groups: plan.groups.map((g) => ({
          ...g,
          id: groupIds.get(g.id) ?? newId(),
        })),
        attempts: plan.attempts.map((a) => ({
          ...clone(a),
          id: attemptIds.get(a.id) ?? newId(),
          groupId:
            a.groupId === null ? null : (groupIds.get(a.groupId) ?? null),
          onRegistered: {
            alsoRetire: a.onRegistered.alsoRetire.flatMap((id) => {
              const mapped = attemptIds.get(id);
              return mapped === undefined ? [] : [mapped];
            }),
          },
        })),
      },
    };
  });
  return { ok: true, writes, removeCycleIds: [], renamed };
}

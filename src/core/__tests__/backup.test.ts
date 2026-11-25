import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  type BackupEntry,
  type BackupFile,
  buildBackup,
  MAX_BACKUP_BYTES,
  NEWER_VERSION_MESSAGE,
  parseBackup,
  planImport,
  serializeBackup,
  summarizeBackup,
} from '../backup';
import type { Cycle, Plan } from '../schema';
import { mkPlan } from './helpers';

const cycle = (id: string, name: string, over: Partial<Cycle> = {}): Cycle => ({
  id,
  name,
  kind: 'priority',
  opensAt: '2027-01-10T12:00:00.000Z',
  timeZone: 'America/New_York',
  checklist: {
    coursesAdded: false,
    remindersSet: false,
    dryRunFingerprint: null,
  },
  createdAt: 1000,
  updatedAt: 2000,
  ...over,
});

const planFor = (
  cycleId: string,
  ...args: Parameters<typeof mkPlan>
): Plan => ({
  ...mkPlan(...args),
  cycleId,
});

const nth = <T>(items: T[], index: number): T => {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
};

const NOW = new Date('2026-11-24T15:30:00.000Z');

/** Two cycles, with groups, a need of 2 and alsoRetire links. */
function sample(): BackupEntry[] {
  return [
    {
      cycle: cycle('c1', 'Fall', {
        checklist: {
          coursesAdded: true,
          remindersSet: true,
          dryRunFingerprint: null,
        },
      }),
      plan: planFor(
        'c1',
        [
          { id: 'a1', code: 'CS 101', crn: '11111', groupId: 'g1', note: 'hi' },
          { id: 'a2', code: 'CS 102', crn: '22222', groupId: 'g1' },
          {
            id: 'a3',
            code: 'MA 200',
            crn: '33333',
            onRegistered: { alsoRetire: ['a1'] },
            onWaitlisted: 'secure',
            onFull: 'retryOnce',
          },
        ],
        [{ id: 'g1', name: 'Core', need: 2 }],
      ),
    },
    {
      cycle: cycle('c2', 'Spring', { kind: 'adddrop' }),
      plan: planFor('c2', [{ id: 'b1', crn: '44444' }]),
    },
  ];
}

const textOf = (file: BackupFile) => serializeBackup(file);
const parse = (entries: BackupEntry[]) =>
  parseBackup(textOf(buildBackup(entries, NOW)));
const errorsOf = (r: ReturnType<typeof parseBackup>) => (r.ok ? [] : r.errors);

describe('buildBackup and serializeBackup', () => {
  it('stamps the format, versions and export time', () => {
    const file = buildBackup(sample(), NOW);
    expect(file).toMatchObject({
      format: 'registration-copilot-backup',
      formatVersion: 1,
      schemaVersion: 1,
      exportedAt: '2026-11-24T15:30:00.000Z',
    });
    expect(file.cycles).toHaveLength(2);
  });

  it('is pretty-printed with 2 spaces and a trailing newline', () => {
    const text = textOf(buildBackup(sample(), NOW));
    expect(text.endsWith('}\n')).toBe(true);
    expect(text).toContain('\n  "format": "registration-copilot-backup",\n');
    expect(text.endsWith('\n\n')).toBe(false);
  });
});

describe('round trip', () => {
  it('build, serialize and parse give back the same data', () => {
    const file = buildBackup(sample(), NOW);
    const parsed = parseBackup(serializeBackup(file));
    expect(parsed).toEqual({ ok: true, file });
  });

  it('holds for random plans with groups and alsoRetire links', () => {
    const entryArb = fc
      .record({
        n: fc.integer({ min: 0, max: 6 }),
        name: fc
          .string({ minLength: 1, maxLength: 20 })
          .filter((s) => s.trim() !== ''),
      })
      .chain(({ n, name }) => {
        const ids = Array.from({ length: n }, (_, i) => `a${i}`);
        return fc
          .tuple(
            ...ids.map((id, i) =>
              fc.record({
                id: fc.constant(id),
                crn: fc.constant(String(10000 + i)),
                groupId: fc.constantFrom<string | null>(null, 'g0', 'g1'),
                note: fc.string({ maxLength: 20 }),
                onWaitlisted: fc.constantFrom('keep', 'secure' as const),
                onFull: fc.constantFrom('next', 'retryOnce' as const),
                onRegistered: fc.record({
                  alsoRetire: fc.subarray(ids.filter((x) => x !== id)),
                }),
              }),
            ),
          )
          .map((attempts) => {
            const sizes = (g: string) =>
              attempts.filter((a) => a.groupId === g).length;
            const groups = (['g0', 'g1'] as const)
              .filter((g) => sizes(g) > 0)
              .map((g) => ({
                id: g,
                name: `Group ${g}`,
                need: Math.min(sizes(g), 2),
              }));
            return { name, attempts, groups };
          });
      });
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 4 }), (parts) => {
        const entries = parts.map(
          ({ name, attempts, groups }, i): BackupEntry => ({
            cycle: cycle(`c${i}`, name.slice(0, 60)),
            plan: planFor(`c${i}`, attempts, groups),
          }),
        );
        const file = buildBackup(entries, NOW);
        expect(parseBackup(serializeBackup(file))).toEqual({ ok: true, file });
      }),
      { numRuns: 200 },
    );
  });

  it('ignores fields it does not know', () => {
    const file = buildBackup(sample(), NOW);
    const withExtras = {
      ...file,
      somethingNew: { a: 1 },
      cycles: file.cycles.map((e) => ({
        ...e,
        extra: true,
        cycle: { ...e.cycle, colour: 'red' },
      })),
    };
    const parsed = parseBackup(JSON.stringify(withExtras));
    expect(parsed).toEqual({ ok: true, file });
  });
});

describe('parseBackup rejects', () => {
  it('text over 5 MB', () => {
    const big = `{"format":"registration-copilot-backup","pad":"${'x'.repeat(MAX_BACKUP_BYTES)}"}`;
    expect(errorsOf(parseBackup(big))).toEqual([
      'This file is too large to be a backup (over 5 MB)',
    ]);
  });

  it('counts bytes, not characters', () => {
    // Under 5 million characters, but over 5 MB once each is three bytes.
    const wide = `"${'€'.repeat(2_000_000)}"`;
    expect(wide.length).toBeLessThan(MAX_BACKUP_BYTES);
    expect(errorsOf(parseBackup(wide))).toEqual([
      'This file is too large to be a backup (over 5 MB)',
    ]);
  });

  it('text that is not JSON', () => {
    expect(parseBackup('hello')).toEqual({
      ok: false,
      errors: ['This is not a valid backup file'],
    });
    expect(errorsOf(parseBackup(''))).toEqual([
      'This is not a valid backup file',
    ]);
    expect(errorsOf(parseBackup('{"format": '))).toEqual([
      'This is not a valid backup file',
    ]);
  });

  it('the wrong format string, or not an object', () => {
    for (const text of [
      '{"format":"something-else"}',
      '[]',
      '7',
      'null',
      '{}',
    ]) {
      expect(errorsOf(parseBackup(text))).toEqual([
        'This is not a Registration Copilot backup file',
      ]);
    }
  });

  it('a newer schemaVersion, with the exact message', () => {
    const file = { ...buildBackup(sample(), NOW), schemaVersion: 2 };
    expect(parseBackup(JSON.stringify(file))).toEqual({
      ok: false,
      errors: [
        'This file was made by a newer version of Registration Copilot. Update the extension and try again.',
      ],
    });
    expect(NEWER_VERSION_MESSAGE).toBe(
      'This file was made by a newer version of Registration Copilot. Update the extension and try again.',
    );
  });

  it('a missing or bad top level', () => {
    const file = buildBackup(sample(), NOW);
    const { exportedAt: _drop, ...noDate } = file;
    expect(errorsOf(parseBackup(JSON.stringify(noDate)))).toEqual([
      'The export date is missing or not valid',
    ]);
    expect(
      errorsOf(parseBackup(JSON.stringify({ ...file, cycles: 'nope' }))),
    ).toEqual(['The list of cycles is missing or not a list']);
  });

  it('a CRN that is not 5 digits, naming the cycle by position and name', () => {
    const entries = sample();
    nth(nth(entries, 1).plan.attempts, 0).crn = '1234';
    expect(errorsOf(parse(entries))).toEqual([
      'Cycle 2 (Spring): CRN 1234 is not 5 digits',
    ]);
  });

  it('other bad fields in plain words', () => {
    const entries = sample();
    nth(entries, 0).cycle.name = '';
    nth(entries, 0).cycle.opensAt = 'tomorrow';
    nth(nth(entries, 1).plan.attempts, 0).onFull = 'sometimes' as never;
    nth(nth(entries, 0).plan.groups, 0).need = 0;
    const errors = errorsOf(parse(entries));
    expect(errors).toContain('Cycle 1: the name must be 1 to 60 characters');
    expect(errors).toContain(
      'Cycle 1: the opening time is not a valid date and time',
    );
    expect(errors).toContain(
      'Cycle 2 (Spring): course 1 has a full rule that is not next or retryOnce',
    );
    expect(errors).toContain(
      'Cycle 1: group 1 has a need that is not a whole number of at least 1',
    );
  });

  it('a plan that belongs to another cycle', () => {
    const entries = sample();
    nth(entries, 1).plan.cycleId = 'c1';
    expect(errorsOf(parse(entries))).toEqual([
      'Cycle 2 (Spring): its plan belongs to a different cycle',
    ]);
  });

  it('an attempt whose group is not in the plan', () => {
    const entries = sample();
    nth(nth(entries, 0).plan.attempts, 0).groupId = 'ghost';
    expect(errorsOf(parse(entries))).toEqual([
      'Cycle 1 (Fall): CS 101 · 11111 is in a group that is not in the plan',
    ]);
  });

  it('an alsoRetire id that is not in the plan', () => {
    const entries = sample();
    nth(nth(entries, 0).plan.attempts, 2).onRegistered.alsoRetire = [
      'a1',
      'ghost',
    ];
    expect(errorsOf(parse(entries))).toEqual([
      'Cycle 1 (Fall): MA 200 · 33333 lists a course to drop that is not in the plan',
    ]);
  });

  it('the same cycle twice', () => {
    const entries = sample();
    nth(entries, 1).cycle.id = 'c1';
    nth(entries, 1).plan.cycleId = 'c1';
    expect(errorsOf(parse(entries))).toEqual([
      'Cycle 2 (Spring): the same cycle appears twice',
    ]);
  });

  it('shows at most five problems, then says how many more', () => {
    const entries: BackupEntry[] = [
      {
        cycle: cycle('c1', 'Fall'),
        plan: planFor(
          'c1',
          Array.from({ length: 8 }, (_, i) => ({
            id: `a${i}`,
            crn: String(i),
          })),
        ),
      },
    ];
    const errors = errorsOf(parse(entries));
    expect(errors).toHaveLength(6);
    expect(errors.slice(0, 5)).toEqual(
      [0, 1, 2, 3, 4].map((i) => `Cycle 1 (Fall): CRN ${i} is not 5 digits`),
    );
    expect(errors[5]).toBe('and 3 more problems');
  });

  it('says "1 more problem" for a single extra one', () => {
    const entries: BackupEntry[] = [
      {
        cycle: cycle('c1', 'Fall'),
        plan: planFor(
          'c1',
          Array.from({ length: 6 }, (_, i) => ({
            id: `a${i}`,
            crn: String(i),
          })),
        ),
      },
    ];
    expect(errorsOf(parse(entries)).at(-1)).toBe('and 1 more problem');
  });
});

describe('summarizeBackup', () => {
  it('counts cycles, attempts and groups and lists the names', () => {
    expect(summarizeBackup(buildBackup(sample(), NOW))).toEqual({
      cycles: 2,
      attempts: 4,
      groups: 1,
      names: ['Fall', 'Spring'],
    });
    expect(summarizeBackup(buildBackup([], NOW))).toEqual({
      cycles: 0,
      attempts: 0,
      groups: 0,
      names: [],
    });
  });
});

describe('planImport', () => {
  const counter = () => {
    let n = 0;
    return () => `new-${++n}`;
  };
  const file = () => buildBackup(sample(), NOW);
  const idsIn = (entries: BackupEntry[]) =>
    entries.flatMap(({ cycle: c, plan }) => [
      c.id,
      plan.cycleId,
      ...plan.groups.map((g) => g.id),
      ...plan.attempts.map((a) => a.id),
    ]);
  const none = { cycles: [] as Cycle[], hasRunInProgress: false };

  describe('copies', () => {
    it('gives everything a new id and never reuses one from the file', () => {
      const result = planImport(file(), none, 'copies', 5000, counter());
      if (!result.ok) throw new Error('refused');
      const fileIds = new Set(idsIn(file().cycles));
      for (const id of idsIn(result.writes))
        expect(fileIds.has(id)).toBe(false);
      const all = result.writes.flatMap(({ cycle: c, plan }) => [
        c.id,
        ...plan.groups.map((g) => g.id),
        ...plan.attempts.map((a) => a.id),
      ]);
      expect(new Set(all).size).toBe(all.length);
      expect(result.removeCycleIds).toEqual([]);
      expect(result.renamed).toBe(0);
    });

    it('remaps cycleId, groupId and alsoRetire inside each new copy', () => {
      const result = planImport(file(), none, 'copies', 5000, counter());
      if (!result.ok) throw new Error('refused');
      const first = result.writes[0];
      expect(first?.plan.cycleId).toBe(first?.cycle.id);
      const [a1, a2, a3] = first?.plan.attempts ?? [];
      expect(a1?.groupId).toBe(first?.plan.groups[0]?.id);
      expect(a2?.groupId).toBe(first?.plan.groups[0]?.id);
      expect(a3?.onRegistered.alsoRetire).toEqual([a1?.id]);
      expect(first?.plan.groups[0]).toMatchObject({ name: 'Core', need: 2 });
      expect(first?.plan.attempts.map((a) => a.crn)).toEqual([
        '11111',
        '22222',
        '33333',
      ]);
      expect(first?.plan.attempts[0]?.note).toBe('hi');
    });

    it('sets createdAt and updatedAt to now and keeps the other cycle fields', () => {
      const result = planImport(file(), none, 'copies', 5000, counter());
      if (!result.ok) throw new Error('refused');
      expect(result.writes[0]?.cycle).toMatchObject({
        createdAt: 5000,
        updatedAt: 5000,
        name: 'Fall',
        checklist: {
          coursesAdded: true,
          remindersSet: true,
          dryRunFingerprint: null,
        },
        kind: 'priority',
      });
      expect(result.writes[1]?.cycle.kind).toBe('adddrop');
    });

    it('does not change the file it was given', () => {
      const f = file();
      const before = JSON.stringify(f);
      planImport(f, none, 'copies', 5000, counter());
      expect(JSON.stringify(f)).toBe(before);
    });

    it('renames a name that already exists, ignoring case', () => {
      const existing = {
        cycles: [cycle('x', 'spring')],
        hasRunInProgress: false,
      };
      const result = planImport(file(), existing, 'copies', 5000, counter());
      if (!result.ok) throw new Error('refused');
      expect(result.writes.map((w) => w.cycle.name)).toEqual([
        'Fall',
        'Spring (imported)',
      ]);
      expect(result.renamed).toBe(1);
    });

    it('counts up when the new name is taken too', () => {
      const existing = {
        cycles: [cycle('x', 'Fall'), cycle('y', 'Fall (imported)')],
        hasRunInProgress: false,
      };
      const result = planImport(file(), existing, 'copies', 5000, counter());
      if (!result.ok) throw new Error('refused');
      expect(result.writes[0]?.cycle.name).toBe('Fall (imported 2)');
    });

    it('renames clashes between two cycles inside the same file', () => {
      const entries: BackupEntry[] = ['a', 'b', 'c', 'd'].map((id) => ({
        cycle: cycle(id, id === 'd' ? 'Other' : 'Fall'),
        plan: planFor(id, []),
      }));
      const result = planImport(
        buildBackup(entries, NOW),
        none,
        'copies',
        5000,
        counter(),
      );
      if (!result.ok) throw new Error('refused');
      expect(result.writes.map((w) => w.cycle.name)).toEqual([
        'Fall',
        'Fall (imported)',
        'Fall (imported 2)',
        'Other',
      ]);
      expect(result.renamed).toBe(2);
    });

    it('keeps a renamed long name within 60 characters', () => {
      const long = 'N'.repeat(60);
      const entries: BackupEntry[] = [
        { cycle: cycle('a', long), plan: planFor('a', []) },
      ];
      const existing = { cycles: [cycle('x', long)], hasRunInProgress: false };
      const result = planImport(
        buildBackup(entries, NOW),
        existing,
        'copies',
        5000,
        counter(),
      );
      if (!result.ok) throw new Error('refused');
      const name = result.writes[0]?.cycle.name ?? '';
      expect(name.length).toBeLessThanOrEqual(60);
      expect(name.endsWith(' (imported)')).toBe(true);
    });

    it('is allowed while a run is in progress', () => {
      const result = planImport(
        file(),
        { cycles: [], hasRunInProgress: true },
        'copies',
        5000,
        counter(),
      );
      expect(result.ok).toBe(true);
    });
  });

  describe('replace', () => {
    const existing = {
      cycles: [cycle('old1', 'One'), cycle('old2', 'Two')],
      hasRunInProgress: false,
    };

    it('keeps the original ids and removes every existing cycle', () => {
      const result = planImport(file(), existing, 'replace', 5000, counter());
      expect(result).toEqual({
        ok: true,
        writes: file().cycles,
        removeCycleIds: ['old1', 'old2'],
        renamed: 0,
      });
    });

    it('keeps timestamps and names as they were in the file', () => {
      const result = planImport(file(), existing, 'replace', 5000, counter());
      if (!result.ok) throw new Error('refused');
      expect(result.writes[0]?.cycle).toMatchObject({
        createdAt: 1000,
        updatedAt: 2000,
      });
    });

    it('is refused while a run is in progress', () => {
      expect(
        planImport(
          file(),
          { ...existing, hasRunInProgress: true },
          'replace',
          5000,
          counter(),
        ),
      ).toEqual({ ok: false, error: 'run_in_progress' });
    });

    it('with nothing stored, removes nothing', () => {
      const result = planImport(file(), none, 'replace', 5000, counter());
      expect(result).toMatchObject({ ok: true, removeCycleIds: [] });
    });
  });
});

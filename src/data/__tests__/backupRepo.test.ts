import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mkPlan } from '../../core/__tests__/helpers';
import {
  type BackupEntry,
  buildBackup,
  parseBackup,
  planImport,
  serializeBackup,
} from '../../core/backup';
import type { Cycle, Plan } from '../../core/schema';
import { cycleKey, indexKey, planKey } from '../keys';
import {
  createCycle,
  getBackupMeta,
  getPlan,
  listCycles,
  readAllForBackup,
  savePlan,
  setLastExport,
  writeImport,
} from '../repo';

const base = {
  kind: 'priority' as const,
  opensAt: '2027-01-10T12:00:00.000Z',
  timeZone: 'America/New_York',
};

const cycle = (id: string, name: string): Cycle => ({
  id,
  name,
  ...base,
  checklist: {
    coursesAdded: false,
    remindersSet: false,
    dryRunFingerprint: null,
  },
  createdAt: 1000,
  updatedAt: 2000,
});

const entry = (id: string, name: string, size = 2): BackupEntry => ({
  cycle: cycle(id, name),
  plan: {
    ...mkPlan(Array.from({ length: size }, (_, i) => ({ id: `${id}-a${i}` }))),
    cycleId: id,
  },
});

const counter = () => {
  let n = 0;
  return () => `n${++n}`;
};
const NOW = new Date('2026-11-24T15:30:00.000Z');

const allKeys = async () => Object.keys(await browser.storage.local.get(null));
const names = async () => (await listCycles()).cycles.map((c) => c.name);

/** Seeds cycles through the normal repo calls. */
async function seed(...labels: string[]) {
  const made: Cycle[] = [];
  for (const name of labels) {
    const c = await createCycle({ name, ...base });
    await savePlan({
      ...mkPlan([{ id: `${name}-1` }, { id: `${name}-2` }]),
      cycleId: c.id,
    });
    made.push(c);
  }
  return made;
}

beforeEach(() => fakeBrowser.reset());

describe('readAllForBackup', () => {
  it('is empty with nothing stored', async () => {
    expect(await readAllForBackup()).toEqual({ entries: [], unreadable: [] });
  });

  it('returns every cycle with its plan, in list order', async () => {
    const [a, b] = await seed('Fall', 'Spring');
    const { entries, unreadable } = await readAllForBackup();
    expect(unreadable).toEqual([]);
    expect(entries.map((e) => e.cycle.name)).toEqual(['Fall', 'Spring']);
    expect(entries[0]?.cycle).toEqual((await listCycles()).cycles[0]);
    expect(entries[0]?.plan).toEqual(await getPlan(a?.id ?? ''));
    expect(entries[1]?.plan.attempts).toHaveLength(2);
    expect(b?.id).toBe(entries[1]?.cycle.id);
  });

  it('treats a missing plan as empty', async () => {
    const [a] = await seed('Fall');
    await browser.storage.local.remove(planKey(a?.id ?? ''));
    const { entries } = await readAllForBackup();
    expect(entries[0]?.plan).toEqual({
      cycleId: a?.id,
      groups: [],
      attempts: [],
    });
  });

  it('lists unreadable records and leaves them alone', async () => {
    const [a, b, c] = await seed('Good', 'BadCycle', 'BadPlan');
    const garbageCycle = { id: b?.id, nonsense: true };
    const garbagePlan = { cycleId: c?.id, attempts: 'x' };
    await browser.storage.local.set({
      [cycleKey(b?.id ?? '')]: garbageCycle,
      [planKey(c?.id ?? '')]: garbagePlan,
    });
    const { entries, unreadable } = await readAllForBackup();
    expect(entries.map((e) => e.cycle.name)).toEqual(['Good']);
    expect(unreadable).toEqual([cycleKey(b?.id ?? ''), planKey(c?.id ?? '')]);
    const raw = await browser.storage.local.get([
      cycleKey(b?.id ?? ''),
      planKey(c?.id ?? ''),
    ]);
    expect(raw[cycleKey(b?.id ?? '')]).toEqual(garbageCycle);
    expect(raw[planKey(c?.id ?? '')]).toEqual(garbagePlan);
    expect(a).toBeDefined();
  });

  it('reports an unreadable index', async () => {
    await browser.storage.local.set({ [indexKey()]: { cycleIds: 5 } });
    expect(await readAllForBackup()).toEqual({
      entries: [],
      unreadable: [indexKey()],
    });
  });
});

describe('writeImport', () => {
  const importFile = () =>
    buildBackup([entry('f1', 'Imported A'), entry('f2', 'Imported B', 3)], NOW);

  it('copies mode adds new cycles beside the existing ones', async () => {
    const [x, y] = await seed('Fall', 'Spring');
    const before = await getPlan(x?.id ?? '');
    const plan = planImport(
      importFile(),
      { cycles: (await listCycles()).cycles, hasRunInProgress: false },
      'copies',
      5000,
      counter(),
    );
    if (!plan.ok) throw new Error('refused');
    await writeImport(plan);

    const listed = (await listCycles()).cycles;
    expect(listed.map((c) => c.name)).toEqual([
      'Fall',
      'Spring',
      'Imported A',
      'Imported B',
    ]);
    expect(listed.slice(2).map((c) => c.id)).toEqual(
      plan.writes.map((w) => w.cycle.id),
    );
    expect((await getPlan(listed[3]?.id ?? '')).attempts).toHaveLength(3);
    expect(await getPlan(x?.id ?? '')).toEqual(before);
    expect(y?.id).toBe(listed[1]?.id);
  });

  it('replace mode removes the old records and keeps none of their keys', async () => {
    const old = await seed('Fall', 'Spring', 'Summer');
    const plan = planImport(
      importFile(),
      { cycles: (await listCycles()).cycles, hasRunInProgress: false },
      'replace',
      5000,
      counter(),
    );
    if (!plan.ok) throw new Error('refused');
    await writeImport(plan);

    expect(await names()).toEqual(['Imported A', 'Imported B']);
    const keys = await allKeys();
    for (const c of old) {
      expect(keys).not.toContain(cycleKey(c.id));
      expect(keys).not.toContain(planKey(c.id));
    }
    expect(keys.sort()).toEqual(
      [
        indexKey(),
        'meta',
        cycleKey('f1'),
        planKey('f1'),
        cycleKey('f2'),
        planKey('f2'),
      ].sort(),
    );
    expect((await listCycles()).cycles[0]?.id).toBe('f1');
  });

  it('replace keeps a cycle whose id is in the file (a re-import)', async () => {
    await seed('Fall');
    const first = (await readAllForBackup()).entries;
    const file = buildBackup(first, NOW);
    const plan = planImport(
      file,
      { cycles: (await listCycles()).cycles, hasRunInProgress: false },
      'replace',
      5000,
      counter(),
    );
    if (!plan.ok) throw new Error('refused');
    expect(plan.removeCycleIds).toEqual([first[0]?.cycle.id]);
    await writeImport(plan);
    expect(await names()).toEqual(['Fall']);
    expect(await getPlan(first[0]?.cycle.id ?? '')).toEqual(first[0]?.plan);
  });

  it('a failed second call still lists exactly the new cycles', async () => {
    const old = await seed('Fall', 'Spring');
    const plan = planImport(
      importFile(),
      { cycles: (await listCycles()).cycles, hasRunInProgress: false },
      'replace',
      5000,
      counter(),
    );
    if (!plan.ok) throw new Error('refused');
    const spy = vi
      .spyOn(browser.storage.local, 'remove')
      .mockRejectedValue(new Error('storage went away'));
    await expect(writeImport(plan)).resolves.toBeUndefined();
    spy.mockRestore();

    expect(await names()).toEqual(['Imported A', 'Imported B']);
    // The old records are still there, but nothing lists them.
    const keys = await allKeys();
    for (const c of old) expect(keys).toContain(cycleKey(c.id));
    expect((await listCycles()).unreadable).toEqual([]);
  });

  it('never lists orphan records', async () => {
    await seed('Fall');
    await browser.storage.local.set({
      [cycleKey('orphan')]: cycle('orphan', 'Orphan'),
      [planKey('orphan')]: entry('orphan', 'Orphan').plan,
    });
    expect(await names()).toEqual(['Fall']);
    expect((await readAllForBackup()).entries.map((e) => e.cycle.name)).toEqual(
      ['Fall'],
    );
  });

  it('writes nothing if any record is invalid', async () => {
    await seed('Fall');
    const before = await browser.storage.local.get(null);
    const bad = {
      writes: [
        entry('f1', 'Fine'),
        { cycle: cycle('f2', ''), plan: entry('f2', 'x').plan },
      ],
      removeCycleIds: [],
      renamed: 0,
    };
    await expect(writeImport(bad)).rejects.toThrow();
    expect(await browser.storage.local.get(null)).toEqual(before);

    const mismatched = {
      writes: [{ cycle: cycle('f1', 'One'), plan: entry('other', 'x').plan }],
      removeCycleIds: [],
      renamed: 0,
    };
    await expect(writeImport(mismatched)).rejects.toThrow(
      'belongs to another cycle',
    );
    expect(await browser.storage.local.get(null)).toEqual(before);
  });

  it('exports, serializes, parses and imports back the same content', async () => {
    await seed('Fall', 'Spring');
    const { entries } = await readAllForBackup();
    const parsed = parseBackup(serializeBackup(buildBackup(entries, NOW)));
    if (!parsed.ok) throw new Error(parsed.errors.join('; '));

    fakeBrowser.reset();
    const plan = planImport(
      parsed.file,
      { cycles: [], hasRunInProgress: false },
      'replace',
      5000,
      counter(),
    );
    if (!plan.ok) throw new Error('refused');
    await writeImport(plan);
    const again = await readAllForBackup();
    expect(again.entries).toEqual(entries);
  });

  it('imports 50 cycles of 30 attempts each', async () => {
    const entries = Array.from({ length: 50 }, (_, i) => ({
      cycle: cycle(`c${i}`, `Cycle ${i}`),
      plan: {
        ...mkPlan(
          Array.from({ length: 30 }, (_, j) => ({
            id: `c${i}-a${j}`,
            crn: String(10000 + j),
            code: `CS ${j}`,
          })),
        ),
        cycleId: `c${i}`,
      } satisfies Plan,
    }));
    await seed('Existing');
    const plan = planImport(
      buildBackup(entries, NOW),
      { cycles: (await listCycles()).cycles, hasRunInProgress: false },
      'copies',
      5000,
      counter(),
    );
    if (!plan.ok) throw new Error('refused');
    await writeImport(plan);

    const { cycles } = await listCycles();
    expect(cycles).toHaveLength(51);
    expect(cycles.slice(1).map((c) => c.name)).toEqual(
      entries.map((e) => e.cycle.name),
    );
    const last = cycles[50];
    expect((await getPlan(last?.id ?? '')).attempts).toHaveLength(30);
    const all = await readAllForBackup();
    expect(all.entries).toHaveLength(51);
    expect(all.unreadable).toEqual([]);
  });
});

describe('backupMeta', () => {
  it('defaults to never exported, without writing anything', async () => {
    expect(await getBackupMeta()).toEqual({ lastExportAt: null });
    expect(await allKeys()).not.toContain('backupMeta');
  });

  it('remembers the last export', async () => {
    await setLastExport(1234);
    expect(await getBackupMeta()).toEqual({ lastExportAt: 1234 });
    await setLastExport(5678);
    expect(await getBackupMeta()).toEqual({ lastExportAt: 5678 });
    expect((await browser.storage.local.get('backupMeta')).backupMeta).toEqual({
      lastExportAt: 5678,
    });
  });

  it('treats an unreadable record as never exported', async () => {
    await browser.storage.local.set({ backupMeta: { lastExportAt: 'soon' } });
    expect(await getBackupMeta()).toEqual({ lastExportAt: null });
  });

  it('the only new key is backupMeta', async () => {
    await seed('Fall');
    await setLastExport(1);
    for (const key of await allKeys()) {
      expect(key).toMatch(/^(meta|index|backupMeta|cycle:.+|plan:.+)$/);
    }
  });
});

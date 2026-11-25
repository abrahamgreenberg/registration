import { describe, expect, it } from 'vitest';
import { mkPlan } from '../../core/__tests__/helpers';
import {
  type BackupEntry,
  buildBackup,
  type ImportPlan,
} from '../../core/backup';
import type { RunStatus } from '../../core/runView';
import type { Cycle } from '../../core/schema';
import {
  type ImportDeps,
  RUN_IN_PROGRESS_TEXT,
  runImport,
} from '../importFlow';

const cycle = (id: string, name: string): Cycle => ({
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
  createdAt: 1,
  updatedAt: 2,
});
const entry = (id: string, name: string): BackupEntry => ({
  cycle: cycle(id, name),
  plan: { ...mkPlan([{ id: `${id}-a` }]), cycleId: id },
});
const file = () =>
  buildBackup([entry('f1', 'Fall'), entry('f2', 'Spring')], new Date(0));

const status = (run: 'running' | 'finished' | null): RunStatus => ({
  run: run && { cycleId: 'old1', status: run, startedAt: 1 },
  unreadable: false,
  lastRan: {},
});

function setup(
  run: 'running' | 'finished' | null = null,
  existing: Cycle[] = [],
  over: Partial<ImportDeps> = {},
) {
  const log: string[] = [];
  let written: ImportPlan | null = null;
  let n = 0;
  const deps: ImportDeps = {
    listCycles: async () => existing,
    loadRunStatus: async () => status(run),
    writeImport: async (plan) => {
      log.push('write');
      written = plan;
    },
    now: () => 5000,
    newId: () => `id${++n}`,
    ...over,
  };
  return { deps, log, written: () => written };
}

describe('runImport: copies', () => {
  it('adds the cycles even while a run is in progress', async () => {
    const s = setup('running');
    const out = await runImport(file(), 'copies', s.deps);
    expect(out).toEqual({ ok: true, message: 'Added 2 cycles.' });
    expect(s.log).toEqual(['write']);
    expect(s.written()?.removeCycleIds).toEqual([]);
    expect(s.written()?.writes).toHaveLength(2);
  });

  it('says how many were renamed', async () => {
    const s = setup(null, [cycle('x', 'Fall')]);
    const out = await runImport(file(), 'copies', s.deps);
    expect(out).toEqual({ ok: true, message: 'Added 2 cycles (1 renamed).' });
    expect(s.written()?.writes.map((w) => w.cycle.name)).toEqual([
      'Fall (imported)',
      'Spring',
    ]);
  });

  it('uses the singular for one cycle', async () => {
    const one = buildBackup([entry('f1', 'Fall')], new Date(0));
    expect((await runImport(one, 'copies', setup().deps)).message).toBe(
      'Added 1 cycle.',
    );
  });
});

describe('runImport: replace', () => {
  const existing = [cycle('old1', 'One'), cycle('old2', 'Two')];

  it('is refused while a run is in progress, changing nothing', async () => {
    const s = setup('running', existing);
    const out = await runImport(file(), 'replace', s.deps);
    expect(out).toEqual({ ok: false, message: RUN_IN_PROGRESS_TEXT });
    expect(RUN_IN_PROGRESS_TEXT).toBe(
      'A run is in progress. Finish or end it first.',
    );
    expect(s.log).toEqual([]);
  });

  it('goes ahead when the run is over', async () => {
    const s = setup('finished', existing);
    const out = await runImport(file(), 'replace', s.deps);
    expect(out).toEqual({
      ok: true,
      message: 'Replaced your plans with 2 cycles.',
    });
    expect(s.log).toEqual(['write']);
    expect(s.written()?.removeCycleIds).toEqual(['old1', 'old2']);
    expect(s.written()?.writes.map((w) => w.cycle.id)).toEqual(['f1', 'f2']);
  });

  it('works with no run at all', async () => {
    const s = setup(null, existing);
    expect((await runImport(file(), 'replace', s.deps)).ok).toBe(true);
    expect(s.log).toEqual(['write']);
  });
});

describe('runImport: failures', () => {
  it('reports a failed write in the error text', async () => {
    const s = setup(null, [], {
      writeImport: async () => {
        throw new Error('The storage is full.');
      },
    });
    expect(await runImport(file(), 'copies', s.deps)).toEqual({
      ok: false,
      message: 'The storage is full.',
    });
  });
});

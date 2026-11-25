import { describe, expect, it } from 'vitest';
import {
  addAttempt,
  copyPlan,
  emptyPlan,
  findDuplicateCrns,
  groupColorIndexes,
  groupSuggestions,
  groupSummary,
  moveAttempt,
  removeAttempt,
  renameGroup,
  setAlsoRetire,
  setAttemptRules,
  setGroupNeed,
  ungroup,
  updateAttempt,
  validateCrn,
} from '../plan';
import { at, deepFreeze, grp, planWith } from './helpers';

describe('addAttempt', () => {
  it('appends at the bottom with schema defaults', () => {
    const p = planWith([{ crn: '11111' }, { crn: '22222' }]);
    expect(p.attempts.map((a) => a.crn)).toEqual(['11111', '22222']);
    expect(at(p, 0)).toMatchObject({
      code: '',
      title: '',
      groupId: null,
      note: '',
      onRegistered: { alsoRetire: [] },
      onWaitlisted: 'keep',
      onFull: 'next',
    });
  });

  it('treats a blank group as ungrouped and creates no group', () => {
    const p = planWith([{ crn: '11111', groupName: '   ' }]);
    expect(at(p, 0).groupId).toBeNull();
    expect(p.groups).toEqual([]);
  });

  it('creates a group with need 1, then reuses it case-insensitively', () => {
    const p = planWith([
      { crn: '11111', groupName: 'Math' },
      { crn: '22222', groupName: ' math ' },
    ]);
    expect(p.groups).toHaveLength(1);
    expect(grp(p, 0)).toMatchObject({ name: 'Math', need: 1 });
    expect(at(p, 1).groupId).toBe(grp(p, 0).id);
  });

  it('does not mutate its input', () => {
    const before = deepFreeze(planWith([{ crn: '11111', groupName: 'A' }]));
    expect(() =>
      addAttempt(before, { crn: '22222', groupName: 'B' }),
    ).not.toThrow();
  });
});

describe('updateAttempt', () => {
  it('patches fields and leaves the group alone when groupName is absent', () => {
    const p = planWith([{ crn: '11111', groupName: 'A' }]);
    const q = updateAttempt(p, at(p, 0).id, { title: 'Calc' });
    expect(at(q, 0).title).toBe('Calc');
    expect(at(q, 0).groupId).toBe(at(p, 0).groupId);
  });

  it('changes group by name and removes the group it leaves empty', () => {
    const p = planWith([{ crn: '11111', groupName: 'A' }]);
    const q = updateAttempt(p, at(p, 0).id, { groupName: 'b' });
    expect(q.groups.map((g) => g.name)).toEqual(['b']);
    expect(at(q, 0).groupId).toBe(grp(q, 0).id);
  });

  it('keeps a group that still has another attempt', () => {
    const p = planWith([
      { crn: '11111', groupName: 'A' },
      { crn: '22222', groupName: 'A' },
    ]);
    const q = updateAttempt(p, at(p, 0).id, { groupName: '' });
    expect(q.groups).toHaveLength(1);
    expect(at(q, 0).groupId).toBeNull();
  });

  it('joins an existing group case-insensitively', () => {
    const p = planWith([{ crn: '11111', groupName: 'A' }, { crn: '22222' }]);
    const q = updateAttempt(p, at(p, 1).id, { groupName: 'a' });
    expect(q.groups).toHaveLength(1);
    expect(at(q, 1).groupId).toBe(grp(q, 0).id);
  });

  it('ignores an unknown id and does not mutate', () => {
    const p = deepFreeze(planWith([{ crn: '11111' }]));
    expect(updateAttempt(p, 'nope', { title: 'x' })).toBe(p);
  });
});

describe('removeAttempt', () => {
  it('removes the attempt and any group left empty', () => {
    const p = planWith([{ crn: '11111', groupName: 'A' }, { crn: '22222' }]);
    const q = removeAttempt(p, at(p, 0).id);
    expect(q.attempts.map((a) => a.crn)).toEqual(['22222']);
    expect(q.groups).toEqual([]);
  });

  it('keeps a group that still has attempts', () => {
    const p = planWith([
      { crn: '11111', groupName: 'A' },
      { crn: '22222', groupName: 'A' },
    ]);
    expect(removeAttempt(p, at(p, 0).id).groups).toHaveLength(1);
  });
});

describe('moveAttempt', () => {
  const crns = (p: ReturnType<typeof planWith>) => p.attempts.map((a) => a.crn);
  const base = () =>
    planWith([{ crn: '11111' }, { crn: '22222' }, { crn: '33333' }]);

  it('moves an attempt to the requested index', () => {
    const p = base();
    expect(crns(moveAttempt(p, at(p, 0).id, 2))).toEqual([
      '22222',
      '33333',
      '11111',
    ]);
    expect(crns(moveAttempt(p, at(p, 2).id, 0))).toEqual([
      '33333',
      '11111',
      '22222',
    ]);
  });

  it('clamps toIndex into range', () => {
    const p = base();
    expect(crns(moveAttempt(p, at(p, 0).id, 99))).toEqual([
      '22222',
      '33333',
      '11111',
    ]);
    expect(crns(moveAttempt(p, at(p, 2).id, -5))).toEqual([
      '33333',
      '11111',
      '22222',
    ]);
  });

  it('does not mutate its input', () => {
    const p = deepFreeze(base());
    expect(() => moveAttempt(p, at(p, 0).id, 1)).not.toThrow();
  });
});

describe('findDuplicateCrns', () => {
  it('flags both rows of a duplicate and nothing else', () => {
    const p = planWith([{ crn: '11111' }, { crn: '22222' }, { crn: '11111' }]);
    expect(findDuplicateCrns(p)).toEqual(new Set([at(p, 0).id, at(p, 2).id]));
  });

  it('flags every row of a triple', () => {
    const p = planWith([{ crn: '11111' }, { crn: '11111' }, { crn: '11111' }]);
    expect(findDuplicateCrns(p).size).toBe(3);
  });

  it('is empty when all CRNs differ', () => {
    expect(
      findDuplicateCrns(planWith([{ crn: '11111' }, { crn: '22222' }])).size,
    ).toBe(0);
  });
});

describe('groupSuggestions', () => {
  const p = planWith([
    { crn: '11111', groupName: 'Math' },
    { crn: '22222', groupName: 'Mythology' },
    { crn: '33333', groupName: 'Science' },
  ]);
  it('matches by prefix, case-insensitively', () => {
    expect(groupSuggestions(p, 'm')).toEqual(['Math', 'Mythology']);
    expect(groupSuggestions(p, 'SCI')).toEqual(['Science']);
    expect(groupSuggestions(p, 'x')).toEqual([]);
  });
  it('returns all groups for a blank prefix', () => {
    expect(groupSuggestions(p, '')).toHaveLength(3);
  });
});

describe('emptyPlan', () => {
  it('has no groups or attempts', () => {
    expect(emptyPlan('c9')).toEqual({
      cycleId: 'c9',
      groups: [],
      attempts: [],
    });
  });
});

describe('copyPlan', () => {
  const source = () => {
    let p = planWith([
      { crn: '11111', groupName: 'A' },
      { crn: '22222', groupName: 'A' },
      { crn: '33333' },
    ]);
    p = updateAttempt(p, at(p, 0).id, {
      onRegistered: { alsoRetire: [at(p, 2).id, 'ghost'] },
      onFull: 'retryOnce',
    });
    return p;
  };

  it('produces entirely new ids and the new cycle id', () => {
    const p = source();
    const c = copyPlan(p, 'c2');
    expect(c.cycleId).toBe('c2');
    const oldIds = new Set([
      ...p.attempts.map((a) => a.id),
      ...p.groups.map((g) => g.id),
    ]);
    const newIds = [
      ...c.attempts.map((a) => a.id),
      ...c.groups.map((g) => g.id),
    ];
    expect(newIds).toHaveLength(oldIds.size);
    expect(new Set(newIds).size).toBe(newIds.length);
    for (const id of newIds) expect(oldIds.has(id)).toBe(false);
  });

  it('keeps order and rules, and remaps groupId and alsoRetire', () => {
    const p = source();
    const c = copyPlan(p, 'c2');
    expect(c.attempts.map((a) => a.crn)).toEqual(['11111', '22222', '33333']);
    expect(c.groups).toHaveLength(1);
    expect(grp(c, 0)).toMatchObject({ name: 'A', need: 1 });
    expect(at(c, 0).groupId).toBe(grp(c, 0).id);
    expect(at(c, 1).groupId).toBe(grp(c, 0).id);
    expect(at(c, 2).groupId).toBeNull();
    expect(at(c, 0).onFull).toBe('retryOnce');
    expect(at(c, 0).onRegistered.alsoRetire).toEqual([at(c, 2).id]);
  });

  it('does not mutate the source', () => {
    const p = deepFreeze(source());
    expect(() => copyPlan(p, 'c2')).not.toThrow();
  });
});

describe('validateCrn', () => {
  it('accepts 5 digits and trims whitespace', () => {
    expect(validateCrn('12345')).toEqual({ ok: true, value: '12345' });
    expect(validateCrn('  12345\n')).toEqual({ ok: true, value: '12345' });
  });
  it.each(['1234', '123456', 'abcde', '1234a', '', '12 345'])(
    'rejects %j',
    (raw) => {
      expect(validateCrn(raw)).toEqual({
        ok: false,
        message: 'CRNs are 5 digits',
      });
    },
  );
});

describe('setAttemptRules', () => {
  const p = planWith([{ crn: '11111' }, { crn: '22222' }]);

  it('changes only the fields given', () => {
    const next = setAttemptRules(p, at(p, 0).id, { onWaitlisted: 'secure' });
    expect(at(next, 0)).toMatchObject({
      onWaitlisted: 'secure',
      onFull: 'next',
    });
    const both = setAttemptRules(next, at(p, 0).id, {
      onFull: 'retryOnce',
      note: 'ask for override',
    });
    expect(at(both, 0)).toMatchObject({
      onWaitlisted: 'secure',
      onFull: 'retryOnce',
      note: 'ask for override',
    });
    expect(at(both, 1)).toEqual(at(p, 1));
  });

  it('ignores undefined fields and unknown ids, and does not mutate', () => {
    deepFreeze(p);
    expect(setAttemptRules(p, at(p, 0).id, { onFull: undefined })).toEqual(p);
    expect(setAttemptRules(p, 'ghost', { note: 'x' })).toBe(p);
  });
});

describe('setAlsoRetire', () => {
  const p = planWith([{ crn: '11111' }, { crn: '22222' }, { crn: '33333' }]);
  const [a, b, c] = [at(p, 0).id, at(p, 1).id, at(p, 2).id];

  it('stores the list in order', () => {
    expect(at(setAlsoRetire(p, a, [c, b]), 0).onRegistered.alsoRetire).toEqual([
      c,
      b,
    ]);
  });
  it('drops its own id, unknown ids and duplicates', () => {
    const next = setAlsoRetire(p, a, [a, b, 'ghost', b, c]);
    expect(at(next, 0).onRegistered.alsoRetire).toEqual([b, c]);
  });
  it('can clear the list and ignores unknown attempts', () => {
    const set = setAlsoRetire(p, a, [b]);
    expect(at(setAlsoRetire(set, a, []), 0).onRegistered.alsoRetire).toEqual(
      [],
    );
    expect(setAlsoRetire(p, 'ghost', [a])).toBe(p);
  });
  it('does not mutate', () => {
    expect(() => setAlsoRetire(deepFreeze(p), a, [b])).not.toThrow();
  });
});

describe('removeAttempt and alsoRetire links', () => {
  it('removes the deleted id from every other attempt', () => {
    let p = planWith([{ crn: '11111' }, { crn: '22222' }, { crn: '33333' }]);
    const [a, b, c] = [at(p, 0).id, at(p, 1).id, at(p, 2).id];
    p = setAlsoRetire(p, a, [b, c]);
    p = setAlsoRetire(p, c, [b]);
    const next = removeAttempt(deepFreeze(p), b);
    expect(next.attempts.map((x) => x.onRegistered.alsoRetire)).toEqual([
      [c],
      [],
    ]);
  });
});

describe('copyPlan with alsoRetire links', () => {
  it('points the copy at the copy, never the original', () => {
    let p = planWith([{ crn: '11111' }, { crn: '22222' }, { crn: '33333' }]);
    const original = p.attempts.map((x) => x.id);
    p = setAlsoRetire(p, original[0] ?? '', [
      original[1] ?? '',
      original[2] ?? '',
    ]);
    p = setAlsoRetire(p, original[2] ?? '', [original[0] ?? '']);
    const copy = copyPlan(p, 'c2');
    const copyIds = copy.attempts.map((x) => x.id);
    expect(at(copy, 0).onRegistered.alsoRetire).toEqual([
      copyIds[1],
      copyIds[2],
    ]);
    expect(at(copy, 2).onRegistered.alsoRetire).toEqual([copyIds[0]]);
    for (const x of copy.attempts) {
      for (const id of x.onRegistered.alsoRetire) {
        expect(copyIds).toContain(id);
        expect(original).not.toContain(id);
      }
    }
  });
});

const genEd = () =>
  planWith([
    { crn: '11111', groupName: 'Gen Ed' },
    { crn: '22222', groupName: 'Gen Ed' },
    { crn: '33333', groupName: 'Gen Ed' },
    { crn: '44444' },
    { crn: '55555', groupName: 'Lab' },
  ]);

describe('renameGroup', () => {
  it('trims and renames', () => {
    const p = genEd();
    const r = renameGroup(p, grp(p, 0).id, '  Humanities ');
    expect(r.ok && r.plan.groups[0]?.name).toBe('Humanities');
  });
  it('allows changing only the case of its own name', () => {
    const p = genEd();
    const r = renameGroup(p, grp(p, 0).id, 'gen ed');
    expect(r.ok && r.plan.groups[0]?.name).toBe('gen ed');
  });
  it('fails, without merging, if another group has the name', () => {
    const p = genEd();
    const r = renameGroup(p, grp(p, 0).id, ' LAB ');
    expect(r).toEqual({
      ok: false,
      message: 'A group with that name already exists',
    });
  });
  it('rejects empty, too long and unknown', () => {
    const p = genEd();
    expect(renameGroup(p, grp(p, 0).id, '   ').ok).toBe(false);
    expect(renameGroup(p, grp(p, 0).id, 'x'.repeat(41)).ok).toBe(false);
    expect(renameGroup(p, grp(p, 0).id, 'x'.repeat(40)).ok).toBe(true);
    expect(renameGroup(p, 'ghost', 'Fine').ok).toBe(false);
  });
  it('does not mutate', () => {
    const p = deepFreeze(genEd());
    expect(() => renameGroup(p, grp(p, 0).id, 'New')).not.toThrow();
  });
});

describe('setGroupNeed', () => {
  it('sets a need within range', () => {
    const p = genEd();
    expect(grp(setGroupNeed(p, grp(p, 0).id, 2), 0).need).toBe(2);
  });
  it('clamps to 1..size', () => {
    const p = genEd();
    const id = grp(p, 0).id;
    expect(grp(setGroupNeed(p, id, 99), 0).need).toBe(3);
    expect(grp(setGroupNeed(p, id, 0), 0).need).toBe(1);
    expect(grp(setGroupNeed(p, id, -4), 0).need).toBe(1);
    expect(grp(setGroupNeed(p, id, 2.9), 0).need).toBe(2);
    const lab = grp(p, 1).id;
    expect(grp(setGroupNeed(p, lab, 3), 1).need).toBe(1);
  });
  it('ignores unknown groups and NaN', () => {
    const p = genEd();
    expect(setGroupNeed(p, 'ghost', 2)).toBe(p);
    expect(setGroupNeed(p, grp(p, 0).id, Number.NaN)).toBe(p);
  });
});

describe('ungroup', () => {
  it('leaves the attempts in place and in order, without the group', () => {
    const p = genEd();
    const next = ungroup(deepFreeze(p), grp(p, 0).id);
    expect(next.attempts.map((a) => a.crn)).toEqual(
      p.attempts.map((a) => a.crn),
    );
    expect(next.attempts.map((a) => a.id)).toEqual(p.attempts.map((a) => a.id));
    expect(next.attempts.slice(0, 3).every((a) => a.groupId === null)).toBe(
      true,
    );
    expect(at(next, 4).groupId).toBe(grp(p, 1).id);
    expect(next.groups.map((g) => g.name)).toEqual(['Lab']);
  });
  it('ignores unknown groups', () => {
    const p = genEd();
    expect(ungroup(p, 'ghost')).toBe(p);
  });
});

describe('need stays within 1..size', () => {
  it('drops when removing an attempt shrinks the group', () => {
    let p = genEd();
    p = setGroupNeed(p, grp(p, 0).id, 3);
    p = removeAttempt(p, at(p, 0).id);
    expect(grp(p, 0).need).toBe(2);
    p = removeAttempt(p, at(p, 0).id);
    expect(grp(p, 0).need).toBe(2 - 1);
  });
  it('drops when an attempt moves to another group', () => {
    let p = genEd();
    p = setGroupNeed(p, grp(p, 0).id, 3);
    p = updateAttempt(p, at(p, 2).id, { groupName: 'Lab' });
    expect(grp(p, 0).need).toBe(2);
    expect(grp(p, 1).need).toBe(1);
  });
  it('removes a group with no attempts left, as before', () => {
    let p = genEd();
    p = removeAttempt(p, at(p, 4).id);
    expect(p.groups.map((g) => g.name)).toEqual(['Gen Ed']);
  });
  it('leaves need alone when it still fits', () => {
    let p = genEd();
    p = setGroupNeed(p, grp(p, 0).id, 2);
    p = removeAttempt(p, at(p, 0).id);
    expect(grp(p, 0).need).toBe(2);
  });
});

describe('groupSummary', () => {
  it('lists groups in order of first appearance with colors, size and ids', () => {
    let p = genEd();
    p = setGroupNeed(p, grp(p, 0).id, 2);
    const s = groupSummary(p);
    expect(s.map((g) => [g.name, g.colorIndex, g.need, g.size])).toEqual([
      ['Gen Ed', 0, 2, 3],
      ['Lab', 1, 1, 1],
    ]);
    expect(s[0]?.attemptIds).toEqual(p.attempts.slice(0, 3).map((a) => a.id));
  });
  it('follows the ranked order, not creation order', () => {
    const p = genEd();
    const moved = moveAttempt(p, at(p, 4).id, 0);
    expect(groupSummary(moved).map((g) => g.name)).toEqual(['Lab', 'Gen Ed']);
  });
  it('is empty without groups and wraps colors after six', () => {
    expect(groupSummary(planWith([{ crn: '11111' }]))).toEqual([]);
    const p = planWith(
      Array.from({ length: 8 }, (_, i) => ({
        crn: String(10000 + i),
        groupName: `G${i}`,
      })),
    );
    expect([...groupColorIndexes(p).values()]).toEqual([
      0, 1, 2, 3, 4, 5, 0, 1,
    ]);
  });
});

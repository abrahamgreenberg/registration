import fc from 'fast-check';
import { expect, it } from 'vitest';
import {
  addAttempt,
  emptyPlan,
  moveAttempt,
  removeAttempt,
  updateAttempt,
} from '../plan';
import type { Plan } from '../schema';
import { deepFreeze } from './helpers';

const groupName = fc.constantFrom(
  '',
  '  ',
  'Math',
  'math',
  ' MATH ',
  'Sci',
  'sci ',
  'Lab',
);

const op = fc.oneof(
  fc.record({
    t: fc.constant('add' as const),
    crn: fc.string(),
    code: fc.string(),
    groupName,
  }),
  fc.record({
    t: fc.constant('move' as const),
    pick: fc.nat(),
    to: fc.integer({ min: -5, max: 50 }),
  }),
  fc.record({ t: fc.constant('remove' as const), pick: fc.nat() }),
  fc.record({ t: fc.constant('group' as const), pick: fc.nat(), groupName }),
);

function assertInvariants(plan: Plan) {
  const attemptIds = plan.attempts.map((a) => a.id);
  expect(new Set(attemptIds).size).toBe(attemptIds.length);
  const groupIds = new Set(plan.groups.map((g) => g.id));
  expect(groupIds.size).toBe(plan.groups.length);
  for (const a of plan.attempts) {
    expect(a.groupId === null || groupIds.has(a.groupId)).toBe(true);
  }
  for (const g of plan.groups) {
    expect(plan.attempts.some((a) => a.groupId === g.id)).toBe(true);
  }
}

it('plan invariants hold for any sequence of add, move, remove and regroup', () => {
  fc.assert(
    fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
      let plan = deepFreeze(emptyPlan('c1'));
      for (const o of ops) {
        const n = plan.attempts.length;
        const target =
          n === 0 ? undefined : plan.attempts[('pick' in o ? o.pick : 0) % n];
        if (o.t === 'add') {
          plan = addAttempt(plan, {
            crn: o.crn,
            code: o.code,
            groupName: o.groupName,
          });
        } else if (target && o.t === 'move') {
          plan = moveAttempt(plan, target.id, o.to);
        } else if (target && o.t === 'remove') {
          plan = removeAttempt(plan, target.id);
        } else if (target && o.t === 'group') {
          plan = updateAttempt(plan, target.id, { groupName: o.groupName });
        }
        deepFreeze(plan);
        assertInvariants(plan);
      }
    }),
  );
});

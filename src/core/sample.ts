import {
  addAttempt,
  emptyPlan,
  setAlsoRetire,
  setAttemptRules,
  setGroupNeed,
} from './plan';
import type { Plan } from './schema';

/**
 * Made-up courses for trying the app out: a mix of solo and grouped courses,
 * a group that needs 2 of 3, secure waitlists, a retry-once course, a note and
 * a cross-group "also drop" link.
 */
export function samplePlan(cycleId: string): Plan {
  let plan = emptyPlan(cycleId);
  const rows = [
    { crn: '21001', code: 'CS 101', title: 'Intro to Programming' },
    { crn: '21002', code: 'MATH 201', title: 'Calculus II' },
    {
      crn: '21003',
      code: 'ENG 110',
      title: 'Academic Writing',
      groupName: 'Gen Ed',
    },
    {
      crn: '21004',
      code: 'HIST 105',
      title: 'World History',
      groupName: 'Gen Ed',
    },
    { crn: '21005', code: 'PHIL 120', title: 'Ethics', groupName: 'Gen Ed' },
    {
      crn: '21006',
      code: 'PHYS 120',
      title: 'Mechanics (MWF)',
      groupName: 'Science',
    },
    {
      crn: '21007',
      code: 'PHYS 120',
      title: 'Mechanics (TTh)',
      groupName: 'Science',
    },
    { crn: '21008', code: 'CHEM 101', title: 'General Chemistry' },
    { crn: '21009', code: 'CS 210', title: 'Data Structures' },
  ];
  for (const row of rows) plan = addAttempt(plan, row);

  const id = (crn: string) => {
    const found = plan.attempts.find((a) => a.crn === crn);
    if (!found) throw new Error(`Sample plan is missing CRN ${crn}`);
    return found.id;
  };

  plan = setAttemptRules(plan, id('21001'), { onFull: 'retryOnce' });
  plan = setAttemptRules(plan, id('21002'), { onWaitlisted: 'secure' });
  plan = setAttemptRules(plan, id('21005'), { onWaitlisted: 'secure' });
  plan = setAttemptRules(plan, id('21009'), { note: 'Needs CS 101 first' });
  plan = setAlsoRetire(plan, id('21006'), [id('21008')]);

  const genEd = plan.attempts.find((a) => a.crn === '21003')?.groupId;
  if (genEd) plan = setGroupNeed(plan, genEd, 2);
  return plan;
}

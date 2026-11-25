import { describe, expect, it } from 'vitest';
import { type GroupChoice, pickerOptions } from '../groupPicker';

const groups: GroupChoice[] = [
  { name: 'Computer Science', colorIndex: 0 },
  { name: 'Maths', colorIndex: 1 },
  { name: 'Gen Ed', colorIndex: 2 },
];

const names = (query: string | null) =>
  pickerOptions(groups, query).map((o) =>
    o.kind === 'none' ? '(none)' : o.kind === 'create' ? `+${o.name}` : o.name,
  );

describe('pickerOptions', () => {
  it('lists every group when opened, even though text is already in the box', () => {
    // The box says "Computer Science", but opening it passes no search text.
    expect(names(null)).toEqual([
      '(none)',
      'Computer Science',
      'Maths',
      'Gen Ed',
    ]);
  });

  it('lists every group for empty or blank text', () => {
    expect(names('')).toEqual(names(null));
    expect(names('   ')).toEqual(names(null));
  });

  it('narrows as the person types, ignoring case', () => {
    expect(names('ma')).toEqual(['(none)', 'Maths', '+ma']);
    expect(names('GEN')).toEqual(['(none)', 'Gen Ed', '+GEN']);
  });

  it('puts names that start with the text before ones that only contain it', () => {
    const list = pickerOptions(
      [
        { name: 'Intro to Maths', colorIndex: 0 },
        { name: 'Maths', colorIndex: 1 },
      ],
      'math',
    );
    expect(list.map((o) => (o.kind === 'group' ? o.name : o.kind))).toEqual([
      'none',
      'Maths',
      'Intro to Maths',
      'create',
    ]);
  });

  it('offers to create a name only when it does not exist yet', () => {
    expect(names('Maths')).toEqual(['(none)', 'Maths']);
    expect(names('  maths ')).toEqual(['(none)', 'Maths']);
    expect(names('Physics')).toEqual(['(none)', '+Physics']);
  });

  it('always offers "No group" first, even with no groups', () => {
    expect(pickerOptions([], null)).toEqual([{ kind: 'none' }]);
  });

  it('keeps each group colour', () => {
    expect(pickerOptions(groups, null)[2]).toEqual({
      kind: 'group',
      name: 'Maths',
      colorIndex: 1,
    });
  });
});

export type GroupChoice = { name: string; colorIndex: number };

export type PickerOption =
  | { kind: 'none' }
  | { kind: 'group'; name: string; colorIndex: number }
  | { kind: 'create'; name: string };

const norm = (s: string) => s.trim().toLowerCase();

/**
 * What the group dropdown offers. With no search text (`query` is null, as
 * when it has just been opened, or empty) every group is listed, so the text
 * already in the box never hides the others. Once the person types, groups
 * that start with the text come first, then ones that contain it. "No group"
 * is always first; a "Create" row is added for a name that does not exist.
 */
export function pickerOptions(
  groups: GroupChoice[],
  query: string | null,
): PickerOption[] {
  const q = query === null ? '' : norm(query);
  const matches =
    q === ''
      ? groups
      : [
          ...groups.filter((g) => norm(g.name).startsWith(q)),
          ...groups.filter(
            (g) => !norm(g.name).startsWith(q) && norm(g.name).includes(q),
          ),
        ];
  const options: PickerOption[] = [{ kind: 'none' }];
  for (const g of matches) {
    options.push({ kind: 'group', name: g.name, colorIndex: g.colorIndex });
  }
  const typed = query?.trim() ?? '';
  if (typed !== '' && !groups.some((g) => norm(g.name) === norm(typed))) {
    options.push({ kind: 'create', name: typed });
  }
  return options;
}

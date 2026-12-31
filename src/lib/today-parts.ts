/** What Today can show under the calories, in the order it starts with. */
export const todayParts = ['nutrients', 'water', 'meals', 'workout', 'weight', 'note'] as const;
export type TodayPart = (typeof todayParts)[number];

export const partNames: Record<TodayPart, string> = {
  nutrients: 'Nutrients',
  water: 'Water',
  meals: 'Meals',
  workout: 'Workout',
  weight: 'Body weight',
  note: 'Note',
};

/** What it shows until someone changes it. Water is only there for who wants to keep track of it. */
const usual: TodayPart[] = ['nutrients', 'meals', 'workout', 'weight', 'note'];

/** Reads the setting: the parts that are shown, in order, such as "meals,weight". */
export const partsOf = (setting: string | null): TodayPart[] =>
  setting === null
    ? usual
    : setting.split(',').filter((part): part is TodayPart => (todayParts as readonly string[]).includes(part));

/** All parts for the page that sets them: the ones that are shown first, then the others. */
export const allParts = (setting: string | null): TodayPart[] => {
  const shown = partsOf(setting);
  return [...shown, ...todayParts.filter((part) => !shown.includes(part))];
};

/** Null when that's how it starts out, so a better start reaches everyone who left it alone. */
export const toSetting = (parts: TodayPart[]): string | null =>
  parts.join(',') === usual.join(',') ? null : parts.join(',');

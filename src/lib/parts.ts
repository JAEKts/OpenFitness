/**
 * A page with parts that people can leave out and put in another order. The setting holds the ones that show, in
 * order, such as "meals,weight". Null is how it starts out, so a better start reaches everyone who left it alone.
 */
export function orderedParts<T extends string>(all: readonly T[], usual: readonly T[]) {
  const shown = (setting: string | null): T[] =>
    setting === null
      ? [...usual]
      : setting.split(',').filter((part): part is T => (all as readonly string[]).includes(part));
  return {
    shown,
    /** For the page that sets them: the ones that show first, then the others. */
    listed: (setting: string | null): T[] => {
      const first = shown(setting);
      return [...first, ...all.filter((part) => !first.includes(part))];
    },
    toSetting: (parts: T[]): string | null => (parts.join() === usual.join() ? null : parts.join()),
  };
}

/** What Today can show under the calories. Water is only there for who wants to keep track of it. */
export const todayNames = {
  nutrients: 'Nutrients',
  water: 'Water',
  meals: 'Meals',
  workout: 'Workout',
  weight: 'Body weight',
  note: 'Note',
} as const;
export type TodayPart = keyof typeof todayNames;
export const todayParts = orderedParts(Object.keys(todayNames) as TodayPart[], [
  'nutrients',
  'meals',
  'workout',
  'weight',
  'note',
]);

/** The charts that Progress can show. The rest is there for who wants it. */
export const chartNames = {
  strength: 'Strength',
  workouts: 'Workouts',
  lifted: 'Weight lifted',
  calories: 'Calories',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
  weight: 'Body weight',
  burn: 'Burn',
} as const;
export type ProgressChart = keyof typeof chartNames;
export const progressCharts = orderedParts(Object.keys(chartNames) as ProgressChart[], [
  'strength',
  'workouts',
  'calories',
  'protein',
  'weight',
  'burn',
]);

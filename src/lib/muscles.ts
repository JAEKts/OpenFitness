/** The groups you can filter exercises by. */
export const groups = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio', 'Stretches'] as const;
export type Group = (typeof groups)[number];

/**
 * The muscles in each group, as the exercise list names them. An exercise you make yourself is filed
 * under the first one, which is why "back", "arms" and "legs" are here too.
 */
export const musclesIn: Record<Exclude<Group, 'Cardio' | 'Stretches'>, string[]> = {
  Chest: ['chest'],
  Back: ['back', 'lats', 'middle back', 'lower back', 'traps'],
  Shoulders: ['shoulders', 'neck'],
  Arms: ['arms', 'biceps', 'triceps', 'forearms'],
  Legs: ['legs', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
  Core: ['abdominals'],
};

export type Filed = { kind: 'strength' | 'cardio' | 'stretch'; muscles: string | null };

export function isIn(group: Group, { kind, muscles }: Filed): boolean {
  if (group === 'Cardio') return kind === 'cardio';
  if (group === 'Stretches') return kind === 'stretch';
  return kind === 'strength' && (muscles ?? '').split(', ').some((muscle) => musclesIn[group].includes(muscle));
}

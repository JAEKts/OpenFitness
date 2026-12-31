import { type Day, englishDate } from './dates.ts';
import { rangeText } from './progression.ts';
import { showSet } from './set-summary.ts';
import type { SetNumbers, SetType, Tracking } from './tracking.ts';
import type { Units, WeightUnit } from './units.ts';

type SharedSet = SetNumbers & { type: SetType; weightUnit: WeightUnit | null; done: boolean };
type SharedExercise = {
  name: string;
  tracking: Tracking;
  range: [from: number, to: number] | null;
  notes: string | null;
  sets: SharedSet[];
};

const letters = { warmup: 'W', drop: 'D', failure: 'F' };

/**
 * A workout as text, the way Strong writes one, so Import workouts can read it on another phone. Only what's done
 * goes in.
 */
export function workoutText(
  { name, day, startedAt, notes }: { name: string; day: Day; startedAt: string; notes: string | null },
  exercises: SharedExercise[],
  units: Units,
): string {
  // Without a comma in 1,000 lb, which could just as well be a decimal one.
  const plain = (text: string) => text.replace(/(\d)[.,\s\u00a0\u202f](\d{3})\b/g, '$1$2');
  const blocks = exercises.flatMap((exercise) => {
    const sets = exercise.sets.filter((set) => set.done);
    if (sets.length === 0) return [];
    let number = 0;
    const lines = sets.map((set) => {
      const label = set.type === 'normal' ? `Set ${++number}` : `${letters[set.type]}`;
      // In the unit it was lifted in, or a pound more or less turns up on the way.
      return `${label}: ${plain(showSet(exercise.tracking, set, { ...units, weight: set.weightUnit ?? units.weight }))}`;
    });
    return [[exercise.name, ...(exercise.notes ? [exercise.notes] : []), ...lines].join('\n')];
  });
  const time = new Date(startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const title = `${name}\n${englishDate(day, 'full', true)} at ${time}`;
  return [title, ...(notes ? [notes] : []), ...blocks].join('\n\n');
}

/** A template as text, for someone to read: "3 × 6–8 Bench Press (Barbell)". */
export function templateText({ name }: { name: string }, exercises: SharedExercise[], units: Units): string {
  const lines = exercises.map((exercise) => {
    const working = exercise.sets.filter(({ type }) => type !== 'warmup');
    const [first] = working;
    const goal = exercise.range
      ? `, ${rangeText(exercise.range)} reps`
      : first && Object.values(first).some((value) => typeof value === 'number')
        ? `, ${showSet(exercise.tracking, first, units)}`
        : '';
    return `${working.length} × ${exercise.name}${goal}`;
  });
  return [name, '', ...lines].join('\n');
}

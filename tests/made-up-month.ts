import { saveWeighIn } from '../src/db/body.ts';
import { addEntry } from '../src/db/diary.ts';
import { allExercises, createExercise } from '../src/db/exercises.ts';
import { setGoal } from '../src/db/goals.ts';
import { saveNote } from '../src/db/notes.ts';
import { insertFood } from '../src/db/own-foods.ts';
import { saveActivity, saveBody, setWeightUnit } from '../src/db/profile.ts';
import { addExercise, addSet, changeSetType, getExercises, joinNext, saveNumbers, tickSet } from '../src/db/sets.ts';
import { setTargets } from '../src/db/targets.ts';
import { setTrainingPlan } from '../src/db/training-plan.ts';
import { finishWorkout, startWorkout } from '../src/db/workouts.ts';
import { addDays } from '../src/lib/dates.ts';
import { freshPhone } from './helpers.ts';

export const start = '2026-03-02';
export const on = (days: number) => addDays(start, days);
export const last = on(29);
/** The evening of the last day. */
export const now = new Date(2026, 2, 31, 20, 0);

/** A month of someone who gains, with one day on which lunch was forgotten, and one workout with everything in it. */
export function month() {
  const { db, ref, cleanUp } = freshPhone();
  setWeightUnit(db, 'lb');
  saveBody(db, { sex: 'male', age: 28, heightCm: 185 });
  saveActivity(db, 45, 4);
  setGoal(db, start, 0.25);
  setTargets(db, start, { kcal: 3000, protein: 180, carbs: 330, fat: 107 });
  setTrainingPlan(db, start, { weekdays: [1, 3, 5], extra: 300 });
  const food = (name: string, per100: [number, number][], brand: string | null = null) =>
    insertFood(db, {
      ...{ kind: 'custom', name, brand, barcode: null, unit: 'g', source: 'user' },
      ...{ serving: { name: '1 bowl', amount: 500 }, per100: new Map(per100) },
    });
  // 291 is fiber. The second one doesn't say how much it has.
  const rice = food('Chicken & rice <spicy>', [[208, 200], [203, 12], [205, 22], [204, 7], [291, 2]]); // prettier-ignore
  const shake = food('=Shake', [[208, 100], [203, 10], [205, 12], [204, 1.5]], 'Ännä’s'); // prettier-ignore
  for (let i = 0; i < 30; i++) {
    saveWeighIn(db, on(i), 200 + i / 10, 'lb');
    if (i !== 10) addEntry(db, ref, on(i), 'lunch', rice, { portionId: null, quantity: 1000, amount: 1000 });
    addEntry(db, ref, on(i), 'dinner', shake, { portionId: null, quantity: 1000, amount: 1000 });
  }
  saveNote(db, on(5), 'Slept badly,\n"very"');

  const workout = startWorkout(db, on(8), 'Push, "heavy"');
  const add = (
    name: string,
    sets: [weight: number | null, reps: number | null, seconds?: number, metres?: number][],
  ) => {
    const id = allExercises(db).find((e) => e.name === name)?.id ?? createExercise(db, name, 'weight_reps', 'chest');
    const row = addExercise(db, 'workout', workout, id);
    sets.forEach(([weight, reps, duration_s = null, distance_m = null], i) => {
      const set = i === 0 ? getExercises(db, 'workout', workout).at(-1)!.sets[0]!.id : addSet(db, 'workout', row);
      saveNumbers(db, 'workout', set, { weight, reps, duration_s, distance_m, weightUnit: 'lb' });
      tickSet(db, set, true);
      if (name === 'Bench Press (Barbell)' && i === 0) changeSetType(db, 'workout', set, 'warmup');
      if (name === 'Bench Press (Barbell)' && i === 2) changeSetType(db, 'workout', set, 'drop');
    });
    return row;
  };
  add('Bench Press (Barbell)', [[45, 10], [190, 5], [135, 8]]); // prettier-ignore
  const dips = add('Chest Dip', [[25, 8]]);
  add('Pull-Up (Assisted)', [[-40, 6]]);
  add('Garage Press', [[80, 12]]);
  add('Plank', [[null, null, 75]]);
  add('Running', [[null, null, 1500, 5000]]);
  joinNext(db, 'workout', dips);
  finishWorkout(db, workout);
  // An hour, on the day it says.
  const [from, to] = [new Date(2026, 2, 10, 18, 30), new Date(2026, 2, 10, 19, 30)].map((at) => at.toISOString());
  db.runSync(
    'UPDATE workout SET started_at = ?, finished_at = ?, notes = ? WHERE id = ?',
    from!,
    to!,
    'Good\none',
    workout,
  );
  db.runSync('UPDATE workout_set SET rpe = 8.5 WHERE weight = 190');
  return { db, ref, workout, cleanUp };
}

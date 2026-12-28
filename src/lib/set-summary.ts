import type { LoggedExercise, LoggedSet } from '../db/workouts.ts';
import { showClock, showNumber } from './numbers.ts';
import { convertWeight, distanceUnit, fromMetres, showWeight, type WeightUnit } from './units.ts';

const inKg = (set: LoggedSet) => convertWeight(set.weight ?? 0, set.weightUnit ?? 'kg', 'kg');

/** One line for an exercise you've done: "3 sets, best 100 kg × 5". */
export function summarise({ tracking, sets }: LoggedExercise, unit: WeightUnit): string {
  const done = sets.filter((set) => set.done);
  if (done.length === 0) return 'No sets ticked yet';
  const count = done.length === 1 ? '1 set' : `${done.length} sets`;

  if (tracking === 'distance_duration') {
    const metres = done.reduce((sum, set) => sum + (set.distance_m ?? 0), 0);
    const seconds = done.reduce((sum, set) => sum + (set.duration_s ?? 0), 0);
    const parts = [
      metres > 0 && `${showNumber(fromMetres(metres, unit), 2)} ${distanceUnit(unit)}`,
      seconds > 0 && showClock(seconds),
    ].filter(Boolean);
    return parts.join(' in ');
  }
  if (tracking === 'duration') {
    return `${count}, longest ${showClock(Math.max(...done.map((set) => set.duration_s ?? 0)))}`;
  }

  // Heaviest first, then most reps at that weight.
  const best = done.reduce((top, set) =>
    inKg(set) > inKg(top) || (inKg(set) === inKg(top) && (set.reps ?? 0) > (top.reps ?? 0)) ? set : top,
  );
  if (!best.weight) return `${count}, best ${best.reps} reps`;
  const plus = tracking === 'bodyweight_reps' ? '+' : '';
  return `${count}, best ${plus}${showWeight(best.weight, best.weightUnit ?? unit, unit)} × ${best.reps}`;
}

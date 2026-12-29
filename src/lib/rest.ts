import { showClock } from './numbers.ts';
import { showSet } from './set-summary.ts';
import type { SetNumbers, SetType, Tracking } from './tracking.ts';
import type { WeightUnit } from './units.ts';

type PlannedSet = SetNumbers & { id: string; type: SetType; weightUnit: WeightUnit | null; done: boolean };
type PlannedExercise = { name: string; tracking: Tracking; rest: number | null; sets: PlannedSet[] };

/** How long to rest, and what comes after, in two parts: the set, then its exercise. */
export type RestPlan = { seconds: number; title: string; text: string };

/**
 * The rest after a set you've just ticked. There's none when the timer is off, when a drop set comes
 * straight after, and when that was the last set of the workout.
 */
export function restAfter(
  exercises: PlannedExercise[],
  setId: string,
  usual: number,
  unit: WeightUnit,
): RestPlan | null {
  const all = exercises.flatMap((exercise) => exercise.sets.map((set) => ({ exercise, set })));
  const at = all.findIndex(({ set }) => set.id === setId);
  if (at < 0) return null;
  const ticked = all[at]!;

  // Whatever is still to do after it, or else what was skipped before it.
  const next = [...all.slice(at + 1), ...all.slice(0, at)].find(({ set }) => !set.done);
  const seconds = ticked.exercise.rest ?? usual;
  if (seconds === 0 || !next) return null;
  if (next === all[at + 1] && next.exercise === ticked.exercise && next.set.type === 'drop') return null;

  // An empty set most likely repeats the one you just did.
  const { exercise, set } = next;
  const isEmpty = set.weight === null && set.reps === null && set.distance_m === null && set.duration_s === null;
  const numbers = !isEmpty ? set : exercise === ticked.exercise ? ticked.set : null;
  const place = exercise.sets.filter(({ type }) => (type === 'warmup') === (set.type === 'warmup')).indexOf(set) + 1;
  const name = `${set.type === 'warmup' ? 'Warm-up' : 'Set'} ${place}`;
  return {
    seconds,
    title: numbers ? `${name}, ${showSet(exercise.tracking, numbers, unit)}` : name,
    text: exercise.name,
  };
}

const longest = 600;

/** The next longer or shorter rest, in steps of 15 seconds. Shorter than 15 seconds is off. */
export function stepRest(seconds: number, direction: 1 | -1): number {
  const steps = seconds / 15;
  const next = direction === 1 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
  return Math.min(longest, Math.max(0, next * 15));
}

export const showRest = (seconds: number) => (seconds === 0 ? 'Off' : showClock(seconds));

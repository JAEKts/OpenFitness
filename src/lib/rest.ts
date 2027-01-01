import { showClock } from './numbers.ts';
import { showSet } from './set-summary.ts';
import { blocksOf } from './supersets.ts';
import { unbroken } from './text.ts';
import type { SetNumbers, SetType, Tracking } from './tracking.ts';
import type { Units, WeightUnit } from './units.ts';

type PlannedSet = SetNumbers & { id: string; type: SetType; weightUnit: WeightUnit | null; done: boolean };
type PlannedExercise = {
  name: string;
  tracking: Tracking;
  rest: number | null;
  group: number | null;
  sets: PlannedSet[];
};

/** How long to rest, and what comes after, in two parts: the set, then its exercise. */
export type RestPlan = { seconds: number; title: string; text: string };

/**
 * The rest after a set you've just ticked. There's none when the timer is off, when a drop set comes
 * straight after, and when that was the last set of the workout. In a superset, it waits until you've
 * done a set of each.
 */
export function restAfter(exercises: PlannedExercise[], setId: string, usual: number, units: Units): RestPlan | null {
  const all = exercises.flatMap((exercise) => exercise.sets.map((set) => ({ exercise, set })));
  const at = all.findIndex(({ set }) => set.id === setId);
  if (at < 0) return null;
  const ticked = all[at]!;

  const isDone = (set: PlannedSet) => set.done || set.id === setId;
  const superset = blocksOf(exercises).find((block) => block.includes(ticked.exercise))!;
  const following = all[at + 1];
  if (following?.exercise === ticked.exercise && following.set.type === 'drop' && !isDone(following.set)) return null;

  const round = (exercise: PlannedExercise) => exercise.sets.filter(isDone).length;
  const toDo = (exercise: PlannedExercise) => exercise.sets.find((set) => !isDone(set));
  if (superset.some((other) => toDo(other) && round(other) < round(ticked.exercise))) return null;

  // Back to the top of the superset, then whatever is still to do after it, or else what was skipped before it.
  const again = superset.length > 1 ? superset.find(toDo) : undefined;
  const next = again
    ? { exercise: again, set: toDo(again)! }
    : [
        ...all.slice(at + 1).filter(({ exercise }) => superset.length === 1 || !superset.includes(exercise)),
        ...all,
      ].find(({ set }) => !isDone(set));
  const seconds = superset.at(-1)!.rest ?? usual;
  if (seconds === 0 || !next) return null;

  // An empty set most likely repeats the one you just did.
  const { exercise, set } = next;
  const isEmpty = set.weight === null && set.reps === null && set.distance_m === null && set.duration_s === null;
  const numbers = !isEmpty ? set : exercise === ticked.exercise ? ticked.set : null;
  const place = exercise.sets.filter(({ type }) => (type === 'warmup') === (set.type === 'warmup')).indexOf(set) + 1;
  const name = `${set.type === 'warmup' ? 'Warm-up' : 'Set'} ${place}`;
  return {
    seconds,
    title: numbers ? `${name}, ${unbroken(showSet(exercise.tracking, numbers, units))}` : name,
    text: exercise.name,
  };
}

/**
 * The set to go to after one you've just ticked. In a superset, that's one of the next exercise, or back at the top.
 * Null at the end of an exercise, so its numbers don't jump out of sight.
 */
export function nextSet(exercises: PlannedExercise[], setId: string): string | null {
  const superset = blocksOf(exercises).find((block) => block.some(({ sets }) => sets.some(({ id }) => id === setId)));
  if (!superset) return null;
  const at = superset.findIndex(({ sets }) => sets.some(({ id }) => id === setId));
  if (superset.length === 1) return upNext(superset[at]!.sets, setId)?.id ?? null;
  for (const { sets } of [...superset.slice(at + 1), ...superset.slice(0, at + 1)]) {
    const toDo = sets.find(({ id, done }) => !done && id !== setId);
    if (toDo) return toDo.id;
  }
  return null;
}

/** The first set that isn't done after this one, so skipping a warm-up doesn't hold things up. */
const upNext = <T extends { id: string; done: boolean }>(sets: T[], setId: string): T | undefined =>
  sets.slice(sets.findIndex(({ id }) => id === setId) + 1).find(({ done }) => !done);

/** The set that's up in an exercise: after the last one that's done, or else one that was skipped. */
export function upNow<T extends { id: string; done: boolean }>(sets: T[]): T | undefined {
  const last = sets.findLast(({ done }) => done);
  return (last && upNext(sets, last.id)) ?? sets.find(({ done }) => !done);
}

const longest = 600;

/** The next longer or shorter rest, in steps of 15 seconds. Shorter than 15 seconds is off. */
export function stepRest(seconds: number, direction: 1 | -1): number {
  const steps = seconds / 15;
  const next = direction === 1 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
  return Math.min(longest, Math.max(0, next * 15));
}

export const showRest = (seconds: number) => (seconds === 0 ? 'Off' : showClock(seconds));

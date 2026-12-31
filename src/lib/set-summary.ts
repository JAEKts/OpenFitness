import { showClock, showNumber } from './numbers.ts';
import type { SetNumbers, Tracking } from './tracking.ts';
import { convertWeight, fromMetres, type Units, type WeightUnit } from './units.ts';

type Numbers = SetNumbers & { weightUnit: WeightUnit | null };

const inKg = ({ weight, weightUnit }: Numbers) => convertWeight(weight ?? 0, weightUnit ?? 'kg', 'kg');
const isTimed = (tracking: Tracking) => tracking === 'duration' || tracking === 'distance_duration';

/** One set: "100 kg × 5", "12 reps" or "5 km in 25:00". Short leaves out units a heading already gives. */
export function showSet(
  tracking: Tracking,
  set: Numbers,
  units: Pick<Units, 'weight' | 'distance'>,
  short = false,
): string {
  if (isTimed(tracking)) {
    const distance = set.distance_m && `${showNumber(fromMetres(set.distance_m, units.distance), 2)} ${units.distance}`;
    const time = set.duration_s && showClock(set.duration_s);
    return [distance, time].filter(Boolean).join(short ? ', ' : ' in ') || '–';
  }
  const reps = set.reps ?? '–';
  const noWeight = set.weight === null || (set.weight === 0 && tracking !== 'weight_reps');
  if (noWeight || tracking === 'reps') return short ? String(reps) : `${reps} ${reps === 1 ? 'rep' : 'reps'}`;

  const { weight: unit } = units;
  const weight = convertWeight(set.weight!, set.weightUnit ?? unit, unit);
  const plus = tracking === 'bodyweight_reps' && weight > 0 ? '+' : '';
  return `${plus}${showNumber(weight, 1)}${short ? '' : ` ${unit}`} × ${reps}`;
}

/** The heaviest set, then the most reps at that weight. For timed exercises, the farthest or longest. */
export function bestSet<T extends Numbers>(tracking: Tracking, sets: T[]): T | undefined {
  const rank = (set: T): [number, number] =>
    isTimed(tracking) ? [set.distance_m ?? 0, set.duration_s ?? 0] : [inKg(set), set.reps ?? 0];
  return sets.reduce<T | undefined>((top, set) => {
    if (!top) return set;
    const [a, b] = rank(set);
    const [topA, topB] = rank(top);
    return a > topA || (a === topA && b > topB) ? set : top;
  }, undefined);
}

/** One line for an exercise you've done: "3 sets, best 100 kg × 5". */
export function summarise(
  { tracking, sets }: { tracking: Tracking; sets: (Numbers & { done: boolean })[] },
  units: Units,
): string {
  const done = sets.filter((set) => set.done);
  if (done.length === 0) return 'No sets ticked yet';

  if (tracking === 'distance_duration') {
    const total = (field: 'distance_m' | 'duration_s') => done.reduce((sum, set) => sum + (set[field] ?? 0), 0);
    return showSet(tracking, { ...done[0]!, distance_m: total('distance_m'), duration_s: total('duration_s') }, units);
  }
  const count = done.length === 1 ? '1 set' : `${done.length} sets`;
  const best = showSet(tracking, bestSet(tracking, done)!, units);
  return `${count}, ${tracking === 'duration' ? 'longest' : 'best'} ${best}`;
}

/** The most you could probably lift once, from the Epley formula. Past 12 reps it isn't reliable. */
export function oneRepMax(weight: number, reps: number): number | null {
  if (weight <= 0 || reps < 1 || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

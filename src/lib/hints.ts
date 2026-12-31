import type { SetNumbers, SetType } from './tracking.ts';
import { convertWeight, type WeightUnit } from './units.ts';

type PlannedSet = SetNumbers & { type: SetType; weightUnit: WeightUnit | null };
type Filled = SetNumbers & { weightUnit: WeightUnit | null };

/** A set with its hint wherever a box is empty, which is what ticking it saves. */
export function withHint(set: Filled, hint: SetNumbers | null, unit: WeightUnit): Filled {
  return {
    weight: set.weight ?? hint?.weight ?? null,
    weightUnit: set.weight === null ? unit : set.weightUnit,
    reps: set.reps ?? hint?.reps ?? null,
    distance_m: set.distance_m ?? hint?.distance_m ?? null,
    duration_s: set.duration_s ?? hint?.duration_s ?? null,
  };
}

/**
 * What shows faintly in the empty boxes of each set, in the unit you use now: the same set last time.
 * Without one to go by, a set most likely repeats the one above it, and the first one goes by the reps you aim for.
 */
export function hintsFor(
  sets: PlannedSet[],
  lastTime: (Filled | undefined)[],
  unit: WeightUnit,
  range: [from: number, to: number] | null = null,
): (SetNumbers | null)[] {
  let above: SetNumbers | null = range && { weight: null, reps: range[0], distance_m: null, duration_s: null };
  return sets.map((set, i) => {
    const last = lastTime[i];
    let hint = above;
    if (last) {
      const weight =
        last.weight === null || last.weightUnit === unit || last.weightUnit === null
          ? last.weight
          : Math.round(convertWeight(last.weight, last.weightUnit, unit) * 10) / 10;
      hint = { ...last, weight };
    }
    const sameUnit = set.weightUnit === null || set.weightUnit === unit;
    above = withHint(sameUnit ? set : { ...set, weight: null }, hint, unit);
    return hint;
  });
}

/** All the sets with their hints filled in, to say what comes next. */
export function fillIn<S extends PlannedSet>(
  sets: S[],
  lastTime: (Filled | undefined)[],
  unit: WeightUnit,
  range: [from: number, to: number] | null = null,
): S[] {
  const hints = hintsFor(sets, lastTime, unit, range);
  return sets.map((set, i) => ({ ...set, ...withHint(set, hints[i]!, unit) }));
}

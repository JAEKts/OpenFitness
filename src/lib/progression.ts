import { barFor } from './plates.ts';
import type { SetNumbers, SetType } from './tracking.ts';
import { convertWeight, type WeightUnit } from './units.ts';

type DoneSet = SetNumbers & { type: SetType; weightUnit: WeightUnit | null };

/** "6–8", or "5" when it's always the same. */
export const rangeText = ([from, to]: [from: number, to: number]) => (from === to ? String(from) : `${from}–${to}`);

/** The least that can go on: a small plate on each side, or the next dumbbell or pin on a machine. */
export function smallestStep(equipment: string | null, plates: number[], unit: WeightUnit): number {
  const usual = unit === 'lb' ? 5 : 2.5;
  const hasBar = barFor(equipment, null, unit) !== null;
  return hasBar && plates.length > 0 ? Math.min(...plates) * 2 : usual;
}

/**
 * The weight to try next, once every working set reached the top of the range with the same weight. That's how most
 * programs go up: more reps first, then more weight. Null when it isn't time yet.
 */
export function nextWeight(
  last: DoneSet[],
  range: [from: number, to: number] | null,
  step: number,
  unit: WeightUnit,
): number | null {
  if (range === null) return null;
  // A drop set is lighter on purpose.
  const working = last.filter(({ type }) => type !== 'warmup' && type !== 'drop');
  const weights = working.map(({ weight, weightUnit }) =>
    weight === null ? null : convertWeight(weight, weightUnit ?? unit, unit),
  );
  const [first] = weights;
  if (first == null || first === 0) return null;
  const isSame = weights.every((weight) => weight !== null && Math.abs(weight - first) < 0.01);
  const isTop = working.every(({ reps }) => reps !== null && reps >= range[1]);
  if (!isSame || !isTop) return null;
  // Pounds turned into kilograms are odd numbers that nobody can load.
  const isOdd = working.some(({ weightUnit }) => weightUnit !== null && weightUnit !== unit);
  return isOdd ? Math.round(first / step + 1) * step : Math.round((first + step) * 100) / 100;
}

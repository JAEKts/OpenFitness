import type { Day } from './dates.ts';
import type { SetNumbers, SetType } from './tracking.ts';
import { convertWeight, type WeightUnit } from './units.ts';

type Past = { day: Day; sets: (SetNumbers & { type: SetType; weightUnit: WeightUnit | null })[] }[];

/** The heaviest you did for so many reps, from and up to, and when you first did. */
export type RepRecord = { from: number; reps: number; weight: number; day: Day };

const most = 12;

/**
 * The best weight for every number of reps, up to twelve. A set of eight counts for one to seven too, so numbers with
 * the same best set are together. `past` has the newest first.
 */
export function repRecords(past: Past, unit: WeightUnit): RepRecord[] {
  const best = new Map<number, { weight: number; day: Day }>();
  for (const { day, sets } of past) {
    for (const { type, weight, weightUnit, reps } of sets) {
      if (type === 'warmup' || weight === null || weight <= 0 || !reps) continue;
      const lifted = convertWeight(weight, weightUnit ?? unit, unit);
      for (let count = 1; count <= Math.min(reps, most); count++) {
        const before = best.get(count);
        // The same weight again: the older day is the one that counts.
        if (!before || lifted >= before.weight - 0.01) best.set(count, { weight: lifted, day });
      }
    }
  }
  const records: RepRecord[] = [];
  for (let reps = 1; reps <= most; reps++) {
    const one = best.get(reps);
    const last = records.at(-1);
    if (!one) break;
    if (last && last.weight === one.weight && last.day === one.day) last.reps = reps;
    else records.push({ from: reps, reps, ...one });
  }
  return records;
}

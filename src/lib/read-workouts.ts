import { isHevy, readHevy } from './hevy.ts';
import type { Imported } from './imported.ts';
import { readStrong } from './strong.ts';
import type { WeightUnit } from './units.ts';

/** Reads a file from Strong or Hevy, or the text that Strong shares. `assumed` is for files that don't say the unit. */
export function readWorkouts(text: string, assumed: WeightUnit): Imported {
  const start = text.replace(/^\uFEFF/, '').trimStart();
  return isHevy(start) ? readHevy(start) : readStrong(start, assumed);
}

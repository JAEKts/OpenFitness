import type { Day } from './dates.ts';
import type { SetNumbers, SetType } from './tracking.ts';
import type { WeightUnit } from './units.ts';

/** Workouts from another app, in the shape that strong.ts and hevy.ts read them into. */
export type ImportedSet = SetNumbers & { type: SetType; weightUnit: WeightUnit | null; rpe: number | null };
export type ImportedExercise = {
  name: string;
  /** Exercises with the same group were done as a superset. */
  group: string | null;
  restSeconds: number | null;
  notes: string | null;
  sets: ImportedSet[];
};
export type ImportedWorkout = {
  name: string;
  day: Day;
  /** The start on the clock, to the minute: "2025-03-04T18:30". The file and shared text agree on this. */
  minute: string;
  startedAt: string;
  /** How long it took, or null when the other app didn't say. */
  seconds: number | null;
  notes: string | null;
  exercises: ImportedExercise[];
};
export type Imported = {
  workouts: ImportedWorkout[];
  /** Some older files don't say if weights are in kilograms or pounds. `assumed` was used for those. */
  saysUnit: boolean;
};

/** What a distance's unit is in metres. */
export const metresIn: Record<string, number> = { m: 1, km: 1000, ft: 0.3048, yd: 0.9144, mi: 1609.344 };

/** "62.5", "62,5" or "1,250.5". Null for an empty field. */
export function readNumber(text: string | undefined): number | null {
  const clean = (text ?? '').trim();
  const number = Number(clean.includes('.') ? clean.replace(/,/g, '') : clean.replace(',', '.'));
  return clean === '' || Number.isNaN(number) ? null : number;
}

const two = (n: number) => String(n).padStart(2, '0');

/** The start time. `offset` is the time zone's distance from UTC in minutes, when it's known. */
export function startAt(
  [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0]: number[],
  offset?: number,
): Pick<ImportedWorkout, 'day' | 'minute' | 'startedAt'> {
  const started =
    offset === undefined
      ? new Date(year, month - 1, day, hour, minute, second)
      : new Date(Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60_000);
  const date = `${year}-${two(month)}-${two(day)}`;
  return { day: date, minute: `${date}T${two(hour)}:${two(minute)}`, startedAt: started.toISOString() };
}

/** The same clock time for a moment, on this phone: "2025-03-04T18:30". */
export function minuteOf(at: string): string {
  const date = new Date(at);
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()];
  return startAt(parts).minute;
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Tuesday, March 4, 2025 at 6:30 PM" or "4 Mar 2025, 18:30", in either order and with either kind of clock. */
export function readWrittenDate(line: string) {
  const clock = /(\d{1,2}):(\d\d)(?::\d\d)?(?:\s*([ap])\.?m\b)?/i.exec(line);
  const rest = clock ? line.replace(clock[0], ' ') : line;
  const month = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(rest)?.[1]?.toLowerCase();
  const year = /\b(20\d\d)\b/.exec(rest)?.[1];
  const day = /\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(rest)?.[1];
  if (!clock || !month || !year || !day) return null;
  const half = clock[3]?.toLowerCase();
  const hour = half ? (Number(clock[1]) % 12) + (half === 'p' ? 12 : 0) : Number(clock[1]);
  return startAt([Number(year), months.indexOf(month) + 1, Number(day), hour, Number(clock[2])]);
}

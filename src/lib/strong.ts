import type { Day } from './dates.ts';
import { plain, singular } from './text.ts';
import type { SetNumbers, SetType } from './tracking.ts';
import type { WeightUnit } from './units.ts';

/**
 * Reads workouts from the Strong app: the file from its Settings > Export Data, or the text its
 * Share button makes.
 */
export type StrongSet = SetNumbers & { type: SetType; weightUnit: WeightUnit | null; rpe: number | null };
export type StrongExercise = {
  name: string;
  /** Exercises with the same group were done as a superset. */
  group: string | null;
  restSeconds: number | null;
  notes: string | null;
  sets: StrongSet[];
};
export type StrongWorkout = {
  name: string;
  day: Day;
  /** The start on the clock, to the minute: "2025-03-04T18:30". The file and shared text agree on this. */
  minute: string;
  startedAt: string;
  /** How long it took, or null when Strong didn't say. */
  seconds: number | null;
  notes: string | null;
  exercises: StrongExercise[];
};
export type StrongImport = {
  workouts: StrongWorkout[];
  /** Some older files don't say if weights are in kilograms or pounds. `assumed` was used for those. */
  saysUnit: boolean;
};

export function readStrong(text: string, assumed: WeightUnit): StrongImport {
  const start = text.replace(/^\uFEFF/, '').trimStart();
  return /^"?(date|workout #)"?\s*[,;\t]/i.test(start) ? readFile(start, assumed) : readShared(start, assumed);
}

const METRES: Record<string, number> = { m: 1, km: 1000, ft: 0.3048, yd: 0.9144, mi: 1609.344 };
const setTypes: Record<string, SetType> = { w: 'warmup', d: 'drop', f: 'failure' };
const two = (n: number) => String(n).padStart(2, '0');

function readNumber(text: string | undefined): number | null {
  const clean = (text ?? '').trim();
  const number = Number(clean.includes('.') ? clean.replace(/,/g, '') : clean.replace(',', '.'));
  return clean === '' || Number.isNaN(number) ? null : number;
}

const readUnit = (text: string | null | undefined): WeightUnit | null =>
  /^lb/i.test(text ?? '') ? 'lb' : /^kg/i.test(text ?? '') ? 'kg' : null;

/** The start time. `offset` is the time zone's distance from UTC in minutes, when it's known. */
function at(
  parts: [year: number, month: number, day: number, hour: number, minute: number, second: number],
  offset?: number,
) {
  const [year, month, day, hour, minute, second] = parts;
  const started =
    offset === undefined
      ? new Date(year, month - 1, day, hour, minute, second)
      : new Date(Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60_000);
  const date = `${year}-${two(month)}-${two(day)}`;
  return { day: date, minute: `${date}T${two(hour)}:${two(minute)}`, startedAt: started.toISOString() };
}

// ---------------------------------------------------------------- The exported file

/** Rows and fields of a CSV file, whichever separator it uses. Quoted fields can hold line breaks. */
export function readCsv(text: string): string[][] {
  const heading = text.slice(0, text.search(/[\r\n]|$/));
  const count = (mark: string) => heading.split(mark).length;
  const separator = [',', ';', '\t'].reduce((a, b) => (count(b) > count(a) ? b : a));
  const field = new RegExp(`("(?:[^"]|"")*"|[^${separator}\\r\\n]*)(${separator}|\\r?\\n|\\r|$)`, 'y');
  const rows: string[][] = [[]];
  while (field.lastIndex < text.length) {
    const [, value = '', end] = field.exec(text)!;
    rows.at(-1)!.push(value.startsWith('"') ? value.slice(1, -1).replace(/""/g, '"') : value);
    if (end !== separator) rows.push([]);
  }
  return rows.filter((row) => row.some((value) => value !== ''));
}

/** "2639", "43m" or "1h 5m", in seconds. */
function readDuration(text: string): number | null {
  if (/^\s*\d+(\.\d+)?\s*$/.test(text)) return Math.round(Number(text));
  const part = (unit: string) => Number(new RegExp(`(\\d+)\\s*${unit}`, 'i').exec(text)?.[1] ?? 0);
  return part('h') * 3600 + part('m') * 60 + part('s') || null;
}

/** Strong has changed this layout several times, so columns are found by their headings. */
function readFile(text: string, assumed: WeightUnit): StrongImport {
  const [header = [], ...rows] = readCsv(text);
  const headings = header.map((heading) => {
    const [, name = '', unit = null] = /^([^(]*?)\s*(?:\((.*)\))?$/.exec(heading.trim().toLowerCase()) ?? [];
    return { name, unit };
  });
  const find = (...names: string[]) => headings.findIndex(({ name }) => names.includes(name));
  // "Duration" is the whole workout's in older files, and one set's in newer ones.
  const newer = find('workout duration') >= 0 && find('seconds') < 0;
  const column = {
    date: find('date'),
    zone: find('timezone', 'time zone'),
    workout: find('workout name', 'workout'),
    length: find('workout duration') >= 0 ? find('workout duration') : find('duration'),
    exercise: find('exercise name', 'exercise'),
    group: find('group'),
    set: find('set order', 'set'),
    weight: find('weight'),
    weightUnit: find('weight unit'),
    reps: find('reps'),
    rpe: find('rpe'),
    distance: find('distance'),
    distanceUnit: find('distance unit'),
    seconds: newer ? find('duration') : find('seconds'),
    rest: find('rest timer'),
    notes: find('exercise notes', 'notes'),
    workoutNotes: find('workout notes'),
  };
  if ([column.date, column.workout, column.exercise, column.set, column.reps].some((place) => place < 0)) {
    throw new Error('This file isn’t a Strong export. In Strong, go to Settings, then Export Data.');
  }

  const unitOf = (place: number) => (place < 0 ? null : headings[place]!.unit);
  let saysUnit = true;
  const workouts: StrongWorkout[] = [];
  let current: { key: string | null; exercise: StrongExercise | null; number: number } = {
    key: null,
    exercise: null,
    number: 0,
  };

  for (const row of rows) {
    const get = (name: keyof typeof column) => (row[column[name]] ?? '').trim();
    const date = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(get('date'));
    if (!date) continue;

    const key = `${get('date')}|${get('workout')}`;
    if (current.key !== key) {
      const zone = /([+-])(\d\d):?(\d\d)/.exec(get('zone'));
      const offset = zone ? (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) * 60 + Number(zone[3])) : undefined;
      const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = date.slice(1).map((n) => Number(n ?? 0));
      workouts.push({
        name: get('workout') || 'Workout',
        ...at([year, month, day, hour, minute, second], offset),
        seconds: readDuration(get('length')),
        notes: get('workoutNotes') || null,
        exercises: [],
      });
      current = { key, exercise: null, number: 0 };
    }

    const order = get('set');
    const seconds = readNumber(get('seconds')) || null;
    if (/^rest/i.test(order)) {
      if (current.exercise) current.exercise.restSeconds ??= seconds;
      continue;
    }
    const type = /^\d+$/.test(order)
      ? 'normal'
      : /^[wdf]\d*$/i.test(order)
        ? setTypes[order.charAt(0).toLowerCase()]
        : null;
    if (!type) continue; // a note, or something newer than this reader

    // The same exercise twice in a row starts over at set 1.
    const number = Number(order) || current.number;
    if (current.exercise?.name !== get('exercise') || number < current.number) {
      current.exercise = {
        name: get('exercise'),
        group: get('group') || null,
        restSeconds: readNumber(get('rest')) || null,
        notes: get('notes') || null,
        sets: [],
      };
      workouts.at(-1)!.exercises.push(current.exercise);
    }
    current.number = number;

    const weight = readNumber(get('weight'));
    const weightUnit = readUnit(get('weightUnit') || unitOf(column.weight));
    if (weight && !weightUnit) saysUnit = false;
    const distance = readNumber(get('distance'));
    const distanceUnit = (get('distanceUnit') || unitOf(column.distance) || '')
      .replace(/^meters?$/i, 'm')
      .toLowerCase();
    current.exercise.sets.push({
      type,
      weight,
      weightUnit: weight === null ? null : (weightUnit ?? assumed),
      reps: readNumber(get('reps')) || null,
      distance_m: distance ? distance * (METRES[distanceUnit] ?? METRES[assumed === 'lb' ? 'mi' : 'km']!) : null,
      duration_s: seconds && Math.round(seconds),
      rpe: readNumber(get('rpe')) || null,
    });
  }
  return { workouts: workouts.filter((workout) => workout.exercises.length > 0), saysUnit };
}

// ---------------------------------------------------------------- Shared text

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Tuesday, March 4, 2025 at 6:30 PM", in either order and with either kind of clock. */
function readLongDate(line: string) {
  const clock = /(\d{1,2}):(\d\d)(?::\d\d)?(?:\s*([ap])\.?m\b)?/i.exec(line);
  const rest = clock ? line.replace(clock[0], ' ') : line;
  const month = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(rest)?.[1]?.toLowerCase();
  const year = /\b(20\d\d)\b/.exec(rest)?.[1];
  const day = /\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(rest)?.[1];
  if (!clock || !month || !year || !day) return null;
  const half = clock[3]?.toLowerCase();
  const hour = half ? (Number(clock[1]) % 12) + (half === 'p' ? 12 : 0) : Number(clock[1]);
  return at([Number(year), months.indexOf(month) + 1, Number(day), hour, Number(clock[2]), 0]);
}

/** "95 lb × 12 reps", "12 reps", "+25 lb × 8 reps", "2.5 mi" or "1:30". */
function readSharedSet(text: string, assumed: WeightUnit): Omit<StrongSet, 'type'> {
  const find = (pattern: RegExp) => pattern.exec(text);
  const weight = find(/([+-]?\d+(?:[.,]\d+)?)\s*(kg|lbs?)\b/i);
  const reps = find(/[×x]\s*(\d+)/i) ?? find(/(\d+)\s*reps?\b/i);
  const distance = find(/(\d+(?:[.,]\d+)?)\s*(km|mi|m|ft|yd)\b/i);
  const clock = find(/(?:(\d+):)?(\d+):(\d\d)\b/);
  const seconds = find(/(\d+)\s*s(?:ec(?:ond)?s?)?\b/i);
  return {
    weight: weight ? readNumber(weight[1]!.replace('+', '')) : null,
    weightUnit: weight ? (readUnit(weight[2]) ?? assumed) : null,
    reps: reps ? Number(reps[1]) : null,
    distance_m: distance ? readNumber(distance[1])! * METRES[distance[2]!.toLowerCase()]! : null,
    duration_s: clock
      ? Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
      : seconds
        ? Number(seconds[1])
        : null,
    rpe: readNumber(find(/(?:@|rpe)\s*(\d+(?:[.,]\d+)?)/i)?.[1]),
  };
}

/** One or more shared workouts, pasted one after the other. */
function readShared(text: string, assumed: WeightUnit): StrongImport {
  const workouts: StrongWorkout[] = [];
  let exercise: StrongExercise | null = null;
  let waiting: string[] = []; // lines that could turn out to be a workout's or an exercise's name
  let gap = false;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') gap = true;
    if (line === '' || /^https?:/i.test(line)) continue;

    const set = /^(?:set\s+\d+|([wdf])\d*)\s*:\s*(.+)$/i.exec(line);
    const workout = workouts.at(-1);
    if (set) {
      // The first line above the sets is the exercise, and any more are notes on it.
      const [name, ...notes] = waiting;
      if (name && workout) {
        exercise = { name, group: null, restSeconds: null, notes: notes.join('\n') || null, sets: [] };
        workout.exercises.push(exercise);
      }
      const type = set[1] ? setTypes[set[1].toLowerCase()]! : 'normal';
      exercise?.sets.push({ type, ...readSharedSet(set[2]!, assumed) });
      waiting = [];
    } else {
      const when = readLongDate(line);
      if (when) {
        workouts.push({ name: waiting.at(-1) ?? 'Workout', ...when, seconds: null, notes: null, exercises: [] });
        exercise = null;
        waiting = [];
      } else {
        if (gap && workout && !exercise) workout.notes = [workout.notes, ...waiting].filter(Boolean).join('\n') || null;
        waiting = gap ? [line] : [...waiting, line];
      }
    }
    gap = false;
  }
  return { workouts: workouts.filter((workout) => workout.exercises.length > 0), saysUnit: true };
}

// ---------------------------------------------------------------- Exercise names

/** The same exercise under another name. Only true matches: anything else becomes your own exercise. */
const otherNames: Record<string, string> = {
  'Around the World': 'Around the World (Dumbbell)',
  'Ball Slams': 'Overhead Slam (Medicine Ball)',
  'Bench Press (Cable)': 'Chest Press (Cable)',
  'Bench Press - Close Grip (Barbell)': 'Close-Grip Bench Press (Barbell)',
  'Bench Press - Wide Grip (Barbell)': 'Wide-Grip Bench Press (Barbell)',
  'Bent Over One Arm Row (Dumbbell)': 'One-Arm Row (Dumbbell)',
  'Bent Over Row - Underhand (Barbell)': 'Underhand Bent Over Row (Barbell)',
  'Cable Pull Through': 'Pull Through (Cable)',
  'Crunch (Stability Ball)': 'Crunch (Exercise Ball)',
  'Hack Squat': 'Hack Squat (Machine)',
  'Incline Bench Press (Cable)': 'Incline Chest Press (Cable)',
  'Inverted Row (Bodyweight)': 'Inverted Row',
  'Kettlebell Swing': 'Swing (Kettlebell)',
  'Knee Raise (Captain’s Chair)': 'Knee Raise on Parallel Bars',
  'Lat Pulldown (Single Arm)': 'One-Arm Lat Pulldown (Cable)',
  'Lat Pulldown - Underhand (Cable)': 'Underhand Lat Pulldown (Cable)',
  'Overhead Press (Cable)': 'Shoulder Press (Cable)',
  'Overhead Press (Dumbbell)': 'Standing Shoulder Press (Dumbbell)',
  'Overhead Press (Smith Machine)': 'Shoulder Press (Smith Machine)',
  'Power Clean': 'Power Clean (Barbell)',
  'Push Press': 'Push Press (Barbell)',
  'Seated Overhead Press (Dumbbell)': 'Seated Shoulder Press (Dumbbell)',
  'Single Leg Bridge': 'One-Leg Glute Bridge',
  'Step-up': 'Step-Up (Bodyweight)',
  'Triceps Pushdown (Cable - Straight Bar)': 'Triceps Pushdown (Cable)',
};

/** Names match without spaces, punctuation or plurals: "Pull Up" is "Pull-Up", "Biceps" is "Bicep". */
export const nameKey = (name: string) => plain(name).split(' ').map(singular).join('');

const otherKeys = new Map(Object.entries(otherNames).map(([theirs, ours]) => [nameKey(theirs), nameKey(ours)]));
export const otherNameKey = (name: string) => otherKeys.get(nameKey(name));

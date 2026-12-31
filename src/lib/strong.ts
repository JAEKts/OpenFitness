import { readCsv } from './csv.ts';
import {
  type Imported,
  type ImportedExercise,
  type ImportedSet,
  type ImportedWorkout,
  metresIn,
  readNumber,
  readWrittenDate,
  startAt,
} from './imported.ts';
import type { SetType } from './tracking.ts';
import type { WeightUnit } from './units.ts';

/**
 * Reads workouts from the Strong app: the file from its Settings > Export Data, or the text its
 * Share button makes.
 */
export const readStrong = (text: string, assumed: WeightUnit): Imported =>
  /^"?(date|workout #)"?\s*[,;\t]/i.test(text) ? readFile(text, assumed) : readShared(text, assumed);

const setTypes: Record<string, SetType> = { w: 'warmup', d: 'drop', f: 'failure' };

const readUnit = (text: string | null | undefined): WeightUnit | null =>
  /^lb/i.test(text ?? '') ? 'lb' : /^kg/i.test(text ?? '') ? 'kg' : null;

// ---------------------------------------------------------------- The exported file

/** "2639", "43m" or "1h 5m", in seconds. */
function readDuration(text: string): number | null {
  if (/^\s*\d+(\.\d+)?\s*$/.test(text)) return Math.round(Number(text));
  const part = (unit: string) => Number(new RegExp(`(\\d+)\\s*${unit}`, 'i').exec(text)?.[1] ?? 0);
  return part('h') * 3600 + part('m') * 60 + part('s') || null;
}

/** Strong has changed this layout several times, so columns are found by their headings. */
function readFile(text: string, assumed: WeightUnit): Imported {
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
    throw new Error('This file isn’t an export of workouts from Strong or Hevy.');
  }

  const unitOf = (place: number) => (place < 0 ? null : headings[place]!.unit);
  let saysUnit = true;
  const workouts: ImportedWorkout[] = [];
  let current: { key: string | null; exercise: ImportedExercise | null; number: number } = {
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
      workouts.push({
        name: get('workout') || 'Workout',
        ...startAt(
          date.slice(1).map((n) => Number(n ?? 0)),
          offset,
        ),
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
      distance_m: distance ? distance * (metresIn[distanceUnit] ?? metresIn[assumed === 'lb' ? 'mi' : 'km']!) : null,
      duration_s: seconds && Math.round(seconds),
      rpe: readNumber(get('rpe')) || null,
    });
  }
  return { workouts: workouts.filter((workout) => workout.exercises.length > 0), saysUnit };
}

// ---------------------------------------------------------------- Shared text

/** "95 lb × 12 reps", "12 reps", "+25 lb × 8 reps", "2.5 mi" or "1:30". */
function readSharedSet(text: string, assumed: WeightUnit): Omit<ImportedSet, 'type'> {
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
    distance_m: distance ? readNumber(distance[1])! * metresIn[distance[2]!.toLowerCase()]! : null,
    duration_s: clock
      ? Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
      : seconds
        ? Number(seconds[1])
        : null,
    rpe: readNumber(find(/(?:@|rpe)\s*(\d+(?:[.,]\d+)?)/i)?.[1]),
  };
}

/** One or more shared workouts, pasted one after the other. */
function readShared(text: string, assumed: WeightUnit): Imported {
  const workouts: ImportedWorkout[] = [];
  let exercise: ImportedExercise | null = null;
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
      const when = readWrittenDate(line);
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

import { readCsv } from './csv.ts';
import {
  type Imported,
  type ImportedExercise,
  type ImportedWorkout,
  metresIn,
  readNumber,
  readWrittenDate,
  startAt,
} from './imported.ts';
import type { SetType } from './tracking.ts';

const setTypes: Record<string, SetType> = { warmup: 'warmup', dropset: 'drop', drop: 'drop', failure: 'failure' };

/** "28 Mar 2025, 17:29" from the app, "Mar 28, 2025, 5:29 PM" or "28.03.2025, 17:29" from the website. */
function readDate(text: string) {
  const dots = /^(\d{1,2})\.(\d{1,2})\.(20\d\d),? (\d{1,2}):(\d\d)/.exec(text)?.slice(1).map(Number);
  if (dots) return startAt([dots[2]!, dots[1]!, dots[0]!, dots[3]!, dots[4]!]);
  // A spreadsheet can turn them into this when it saves the file.
  const iso = /^(20\d\d)-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(text)?.slice(1).map(Number);
  return iso ? startAt(iso) : readWrittenDate(text);
}

/** Whether a file is Hevy's, from its first line. */
export const isHevy = (text: string) => /^[^\r\n]*\bexercise_title\b/.test(text);

/** Reads the file from Hevy's Settings > Export & Import Data: one row for each set. */
export function readHevy(text: string): Imported {
  const [header = [], ...rows] = readCsv(text);
  const column = new Map(header.map((name, i) => [name.trim().toLowerCase(), i]));
  const workouts: ImportedWorkout[] = [];
  let current: { key: string; exercise: ImportedExercise | null; index: number } = {
    key: '',
    exercise: null,
    index: 0,
  };

  for (const row of rows) {
    const get = (name: string) => (row[column.get(name) ?? -1] ?? '').trim();
    /** The column's name has the unit in it, and that goes by the settings in Hevy. */
    const inUnit = (name: string, units: Record<string, number>) => {
      for (const [unit, size] of Object.entries(units)) {
        const value = readNumber(get(`${name}_${unit}`));
        if (value) return { value, unit, size };
      }
      return null;
    };
    const start = readDate(get('start_time'));
    if (!start) throw new Error('The dates in this file can’t be read. Set Hevy to English, then export it again.');

    const key = `${get('start_time')}|${get('title')}`;
    if (key !== current.key) {
      const end = readDate(get('end_time'));
      const seconds = end ? (Date.parse(end.startedAt) - Date.parse(start.startedAt)) / 1000 : 0;
      const notes = get('description') || null;
      workouts.push({ name: get('title') || 'Workout', ...start, seconds: seconds || null, notes, exercises: [] });
      current = { key, exercise: null, index: 0 };
    }

    // The same exercise twice in a row starts over at set 0.
    const [name, group, index] = [get('exercise_title'), get('superset_id') || null, Number(get('set_index'))];
    const { exercise } = current;
    if (exercise === null || exercise.name !== name || exercise.group !== group || index <= current.index) {
      const notes = get('exercise_notes') || null;
      workouts.at(-1)!.exercises.push((current.exercise = { name, group, restSeconds: null, notes, sets: [] }));
    }
    current.index = index;

    const weight = inUnit('weight', { kg: 1, lbs: 1, lb: 1 });
    const distance = inUnit('distance', { km: metresIn.km!, miles: metresIn.mi!, meters: 1 });
    current.exercise!.sets.push({
      type: setTypes[get('set_type').toLowerCase()] ?? 'normal',
      // How much a machine helps is less than your body weight, so it counts down.
      weight: weight && (/\(assisted\)/i.test(name) ? -weight.value : weight.value),
      weightUnit: weight && (weight.unit === 'kg' ? 'kg' : 'lb'),
      reps: readNumber(get('reps')) || null,
      distance_m: distance && distance.value * distance.size,
      duration_s: Math.round(readNumber(get('duration_seconds')) ?? 0) || null,
      rpe: readNumber(get('rpe')) || null,
    });
  }
  return { workouts, saysUnit: true };
}

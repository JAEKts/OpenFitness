import { dayTotals, type DoneWorkout, type Logged } from '../db/export.ts';
import { writeCsv } from './csv.ts';
import { addDays, type Day } from './dates.ts';
import { hevyName } from './exercise-names.ts';
import { measures } from './measures.ts';
import { amountText } from './portions.ts';
import { groupBy } from './scale.ts';
import { smooth } from './trend.ts';
import { convertWeight, fromMetres, type WeightUnit } from './units.ts';

/** The files for a spreadsheet or an AI, by their names. */
export function makeCsvFiles(data: Logged): Record<string, string> {
  // Excel needs the mark in front to see that it's UTF-8. Other apps may trip over it.
  const forSpreadsheets = (rows: (string | number | null)[][]) => `\uFEFF${writeCsv(rows)}`;
  return {
    'days.csv': forSpreadsheets(daysTable(data)),
    'food.csv': forSpreadsheets(foodTable(data)),
    'workouts.csv': writeCsv(hevyTable(data)),
    'measurements.csv': forSpreadsheets(measurementsTable(data)),
    'about.txt': about(data),
  };
}

/** One file with only the workouts, in the layout that other workout apps import. */
export const makeWorkoutsFile = (data: Logged): string => writeCsv(strongTable(data), ';');

const two = (n: number) => String(n).padStart(2, '0');
const units: Record<string, string> = { ug: 'mcg' };
const sources: Record<string, string> = {
  usda_fndds: 'USDA',
  usda_sr: 'USDA',
  usda_branded: 'USDA (label)',
  open_food_facts: 'Open Food Facts',
  user: 'Typed in',
};

/** One row a day, with everything side by side. */
function daysTable(logged: Logged) {
  const { from, to, unit, weighIns, food, workouts, notes, water, targetOn, counting, burned, nutrients } = logged;
  const weights = new Map(weighIns.map(({ day, value, unit: its }) => [day, convertWeight(value, its, unit)]));
  const trend = new Map(
    smooth([...weights].map(([day, value]) => ({ day, value }))).map(({ day, value }) => [day, value]),
  );
  const eaten = groupBy(food, ({ day }) => day);
  const trained = groupBy(workouts, ({ day }) => day);
  const burns = new Map(burned.map((estimate) => [estimate.day, estimate]));
  const noted = new Map(notes.map(({ day, note }) => [day, note]));
  const drunk = new Map(water.map(({ day, ml }) => [day, Math.round(ml)]));
  const main = [208, 203, 205, 291, 204]; // calories, protein, carbs, fiber, fat

  const rows: (string | number | null)[][] = [
    [
      ...['Date', `Body weight (${unit})`, `Weight trend (${unit})`],
      ...['Eaten (kcal)', 'Protein (g)', 'Carbs (g)', 'Fiber (g)', 'Fat (g)', 'Counts for averages', 'Water (ml)'],
      ...['Target (kcal)', 'Target protein (g)', 'Target carbs (g)', 'Target fat (g)'],
      ...['Burned (kcal)', 'Burned at least', 'Burned at most'],
      ...['Workouts', 'Minutes', 'Working sets', `Weight lifted (${unit})`, 'Note'],
    ],
  ];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const items = eaten.get(day);
    const totals = items && dayTotals(items, nutrients);
    const done = trained.get(day) ?? [];
    const sets = done.flatMap(({ exercises }) => exercises.flatMap((exercise) => exercise.sets));
    const working = sets.filter(({ type }) => type !== 'warmup');
    const target = targetOn(day);
    const burn = burns.get(day);
    if (!weights.has(day) && !items && done.length === 0 && !noted.has(day) && !drunk.has(day)) continue;
    rows.push([
      ...[day, weights.get(day) ?? null, trend.get(day) ?? null],
      ...main.map((code) => totals?.get(code)?.amount ?? null),
      items ? (counting.has(day) ? 'yes' : 'no') : null,
      drunk.get(day) ?? null,
      ...(target ? [target.kcal, target.protein, target.carbs, target.fat] : [null, null, null, null]),
      ...(burn ? [Math.round(burn.burn), Math.round(burn.low), Math.round(burn.high)] : [null, null, null]),
      done.length,
      done.length > 0 ? Math.round(done.reduce((sum, workout) => sum + minutes(workout), 0)) || null : null,
      done.length > 0 ? working.length : null,
      done.length > 0
        ? working.reduce(
            (sum, { weight, weightUnit, reps }) =>
              sum + Math.max(0, convertWeight(weight ?? 0, weightUnit ?? unit, unit)) * (reps ?? 0),
            0,
          )
        : null,
      noted.get(day) ?? null,
    ]);
  }
  return rows;
}

/** One row for each food, with every nutrient that any of them has. */
function foodTable({ food, nutrients }: Logged) {
  return [
    [
      ...['Date', 'Time logged', 'Time eaten', 'Meal', 'Food', 'Brand', 'Portion', 'Amount', 'Unit', 'Source'],
      ...nutrients.map(({ name, unit }) => `${name} (${units[unit] ?? unit})`),
      'Has more of',
    ],
    ...food.map((item) => [
      ...[item.day, clock(new Date(item.at)), item.eatenAt, item.meal, item.name, item.brand],
      amountText(item.portion, item.quantity, item.amount, item.unit),
      ...[item.amount, item.unit, sources[item.source] ?? item.source],
      ...nutrients.map(({ code }) => item.nutrients.get(code)?.amount ?? null),
      nutrients
        .filter(({ code }) => item.nutrients.get(code)?.partial)
        .map(({ name }) => name)
        .join(', ') || null,
    ]),
  ];
}

/** One row for each measurement. A blood pressure has two numbers. */
const measurementsTable = ({ measurements }: Logged) => [
  ['Date', 'Time', 'Measurement', 'Value', 'Lower number', 'Unit'],
  ...measurements.map(({ day, at, kind, value, second, unit }) => [
    ...[day, clock(new Date(at)), measures[kind].name, value, second],
    unit === 'bpm' ? 'beats a minute' : unit,
  ]),
];

const clock = (at: Date) => `${two(at.getHours())}:${two(at.getMinutes())}`;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const minutes = ({ startedAt, finishedAt }: DoneWorkout) =>
  Math.max(0, (Date.parse(finishedAt) - Date.parse(startedAt)) / 60_000);

/** An app that reads these files says "Pull Up (Assisted)" with 20 kg, where ours says -20. */
const theirs = (exercise: DoneWorkout['exercises'][number]) => ({
  name: hevyName(
    exercise.name,
    exercise.sets.some(({ weight }) => (weight ?? 0) > 0),
  ),
  weigh: (weight: number | null, from: WeightUnit | null, to: WeightUnit) =>
    weight === null ? null : Math.abs(convertWeight(weight, from ?? to, to)),
});

/** The columns that Hevy exports, which most other apps can read. */
function hevyTable({ workouts, unit, distance: far }: Logged) {
  const setTypes = { normal: 'normal', warmup: 'warmup', drop: 'dropset', failure: 'failure' };
  const written = (at: string) => {
    const date = new Date(at);
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}, ${clock(date)}`;
  };
  const distance = far === 'mi' ? 'distance_miles' : 'distance_km';
  return [
    [
      ...['title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes'],
      ...['set_index', 'set_type', unit === 'lb' ? 'weight_lbs' : 'weight_kg', 'reps', distance],
      ...['duration_seconds', 'rpe'],
    ],
    ...workouts.flatMap((workout) =>
      workout.exercises.flatMap((exercise) => {
        const { name, weigh } = theirs(exercise);
        return exercise.sets.map((set, i) => [
          ...[workout.name, written(workout.startedAt), written(workout.finishedAt), workout.notes ?? ''],
          ...[
            name,
            exercise.group,
            exercise.notes ?? '',
            i,
            setTypes[set.type],
            weigh(set.weight, set.weightUnit, unit),
          ],
          ...[set.reps, set.distance_m && fromMetres(set.distance_m, far), set.duration_s, set.rpe],
        ]);
      }),
    ),
  ];
}

/** The columns that Strong's Android app exported, always in kilograms. It's the only layout that Hevy imports. */
function strongTable({ workouts }: Logged) {
  const letters = { normal: null, warmup: 'W', drop: 'D', failure: 'F' };
  const oneLine = (text: string | null) => (text ?? '').replace(/\s*[\r\n]+\s*/g, ' ');
  return [
    [
      ...['Date', 'Workout Name', 'Exercise Name', 'Set Order', 'Weight', 'Weight Unit', 'Reps', 'RPE', 'Distance'],
      ...['Distance Unit', 'Seconds', 'Notes', 'Workout Notes', 'Workout Duration'],
    ],
    ...workouts.flatMap((workout) => {
      const start = new Date(workout.startedAt);
      const day: Day = `${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}`;
      return workout.exercises.flatMap((exercise) => {
        const { name, weigh } = theirs(exercise);
        let number = 0;
        return exercise.sets.map((set) => [
          ...[`${day} ${clock(start)}:${two(start.getSeconds())}`, workout.name, name],
          letters[set.type] ?? ++number,
          ...[weigh(set.weight, set.weightUnit, 'kg') ?? 0, 'kg', set.reps ?? 0, set.rpe],
          ...(set.distance_m ? [set.distance_m, 'm'] : [null, null]),
          ...[set.duration_s ?? 0, oneLine(exercise.notes), oneLine(workout.notes), `${Math.round(minutes(workout))}m`],
        ]);
      });
    }),
  ];
}

const about = ({ from, to, unit }: Logged) =>
  [
    `Logged in OpenFitness from ${from} to ${to}. https://github.com/JAEKts/OpenFitness`,
    '',
    'days.csv: one row a day, with body weight, food, targets, what the app thinks you burned, and training.',
    'food.csv: one row for each food, with every nutrient.',
    'workouts.csv: one row for each set, with the same columns as an export from Hevy. Most other apps read these.',
    'measurements.csv: one row for each one, such as your waist. Body weight is in days.csv.',
    '',
    `Body weight and the weights in days.csv and workouts.csv are in ${unit}.`,
    'An empty cell means that it isn’t known, which is not the same as zero.',
    '"Has more of" names nutrients that an ingredient of a recipe doesn’t list, so the real amount is higher.',
    '"Counts for averages" says no for today, and for days so far from your usual that something is probably missing.',
    'Dates are the ones on your phone, as year-month-day.',
    '',
  ].join('\r\n');

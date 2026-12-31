import { type Day, toDay } from '../lib/dates.ts';
import { groupBy } from '../lib/scale.ts';
import { showSet } from '../lib/set-summary.ts';
import type { SetNumbers, Tracking } from '../lib/tracking.ts';
import { convertWeight, type WeightUnit } from '../lib/units.ts';
import { getUnits } from './profile.ts';
import type { Db } from './types.ts';

/** What Health Connect calls apart. Each has a permission of its own. */
export type HealthKind = 'workout' | 'food' | 'weight' | 'fat' | 'water';

/** A record the way modules/health-connect takes it. Times are in milliseconds, amounts in kg, liters or %. */
export type HealthRecord = {
  kind: HealthKind;
  id: string;
  /** Goes up with every change, so that a newer one takes the place of the one that's there. */
  version: number;
  start: number;
  end: number;
  title?: string;
  notes?: string;
  meal?: string;
  value?: number;
  /** In grams, by Health Connect's own names, and `energy` in kilocalories. */
  nutrients?: Record<string, number>;
};

/** What came in from other apps has an id that starts with this, and never goes back out. */
const taken = 'health:';
const minute = 60_000;

/** Where each kind comes from: its table, which rows of it, when a row last changed, and when a workout was over. */
const sources: Record<HealthKind, { from: string; where: string; changed: string; over?: string }> = {
  workout: {
    from: 'workout r',
    where: 'r.finished_at IS NOT NULL',
    over: 'r.finished_at',
    // A set that's corrected later doesn't change the workout itself.
    changed: `max(r.updated_at,
      coalesce((SELECT max(x.updated_at) FROM workout_exercise x WHERE x.workout_id = r.id), ''),
      coalesce((SELECT max(s.updated_at) FROM workout_set s JOIN workout_exercise x ON x.id = s.workout_exercise_id
                WHERE x.workout_id = r.id), ''))`,
  },
  food: { from: 'diary_entry r', where: 'true', changed: 'r.updated_at' },
  weight: {
    from: 'body_entry r',
    where: `r.kind = 'weight' AND r.id NOT LIKE '${taken}%'`,
    changed: 'r.updated_at',
  },
  fat: {
    from: 'measurement r',
    where: `r.kind = 'body_fat' AND r.id NOT LIKE '${taken}%'`,
    changed: 'r.updated_at',
  },
  water: { from: 'water r', where: 'true', changed: 'r.updated_at' },
};

/**
 * Which ones to put in Health Connect and which to take out again, for everything that changed since a moment.
 * Null is for the first time. Food for tomorrow has to wait until then, since nothing there can be in the future. So
 * does a workout that was logged as if it took a bit longer still.
 */
export function healthChanges(
  db: Db,
  kind: HealthKind,
  since: number | null,
  now: number = Date.now(),
): { save: string[]; remove: string[] } {
  const { from, where, changed, over = "''" } = sources[kind];
  const rows = db.getAllSync<{ id: string; gone: number }>(
    `SELECT r.id, r.deleted_at IS NOT NULL OR r.log_date > ?1 OR ${over} > ?4 AS gone FROM ${from}
     WHERE ${where} AND (${changed} >= ?2 OR (r.log_date > ?3 AND r.log_date <= ?1) OR (${over} > ?2 AND ${over} <= ?4))
     ORDER BY r.log_date, r.id`,
    toDay(new Date(now)),
    since === null ? '' : new Date(since).toISOString(),
    since === null ? '' : toDay(new Date(since)),
    new Date(now).toISOString(),
  );
  return {
    save: rows.filter(({ gone }) => !gone).map(({ id }) => id),
    remove: since === null ? [] : rows.filter(({ gone }) => gone).map(({ id }) => id),
  };
}

/** The records with these ids, ready to go. */
export function healthRecords(db: Db, kind: HealthKind, ids: string[], now: number = Date.now()): HealthRecord[] {
  const list = JSON.stringify(ids);
  switch (kind) {
    case 'workout':
      return workouts(db, list);
    case 'food':
      return food(db, list, now);
    default:
      return amounts(db, kind, list, now);
  }
}

type Row = { id: string; changed: string };
/** Reads the rows with these ids. */
const read = <T>(db: Db, kind: HealthKind, columns: string, list: string, joined = ''): (T & Row)[] =>
  db.getAllSync<T & Row>(
    `SELECT r.id, ${sources[kind].changed} AS changed, ${columns} FROM ${sources[kind].from} ${joined}
     WHERE r.id IN (SELECT value FROM json_each(?)) ORDER BY r.log_date, r.id`,
    list,
  );

/** When something was, as well as anyone can tell: `at` if that's on the day itself, or else at the usual time. */
function momentOf(day: Day, at: string, usual: string, now: number): number {
  const moment = toDay(new Date(at)) === day ? Date.parse(at) : new Date(`${day}T${usual}:00`).getTime();
  return Math.min(moment, now - minute);
}

/** Weight, body fat and water, which are all just a number at some moment. */
function amounts(db: Db, kind: 'weight' | 'fat' | 'water', list: string, now: number): HealthRecord[] {
  const columns = {
    weight: 'r.value_metric AS value, r.measured_at AS at',
    fat: 'r.value, r.measured_at AS at',
    water: 'r.ml / 1000 AS value, r.created_at AS at',
  };
  return read<{ day: Day; at: string; value: number }>(db, kind, `r.log_date AS day, ${columns[kind]}`, list).map(
    ({ id, changed, day, at, value }) => {
      const start = momentOf(day, at, kind === 'water' ? '12:00' : '07:00', now);
      return { kind, id, version: Date.parse(changed), start, end: start + minute, value };
    },
  );
}

/** The meals that every phone starts with, which are also the only ones Health Connect knows. */
const usualTimes: Record<string, string> = { breakfast: '08:00', lunch: '12:30', dinner: '18:30', snacks: '15:00' };
const perGram: Record<string, number> = { g: 1, mg: 1e3, ug: 1e6, kcal: 1 };
/** What Health Connect calls each nutrient, by USDA's number for it. */
const nutrientNames: Record<number, string> = {
  208: 'energy',
  203: 'protein',
  205: 'totalCarbohydrate',
  291: 'dietaryFiber',
  269: 'sugar',
  204: 'totalFat',
  606: 'saturatedFat',
  605: 'transFat',
  645: 'monounsaturatedFat',
  646: 'polyunsaturatedFat',
  601: 'cholesterol',
  262: 'caffeine',
  320: 'vitaminA',
  404: 'thiamin',
  405: 'riboflavin',
  406: 'niacin',
  410: 'pantothenicAcid',
  415: 'vitaminB6',
  418: 'vitaminB12',
  401: 'vitaminC',
  328: 'vitaminD',
  323: 'vitaminE',
  430: 'vitaminK',
  435: 'folate',
  301: 'calcium',
  312: 'copper',
  303: 'iron',
  304: 'magnesium',
  315: 'manganese',
  305: 'phosphorus',
  306: 'potassium',
  317: 'selenium',
  307: 'sodium',
  309: 'zinc',
};

function food(db: Db, list: string, now: number): HealthRecord[] {
  const inside = groupBy(
    db.getAllSync<{ id: string; code: number; amount: number; unit: string }>(
      `SELECT d.id, n.nutrient_id AS code, n.per_100 * d.amount / 100 AS amount, nutrient.unit
       FROM diary_entry d JOIN food_nutrient n ON n.food_id = d.food_id JOIN nutrient ON nutrient.id = n.nutrient_id
       WHERE d.id IN (SELECT value FROM json_each(?))`,
      list,
    ),
    ({ id }) => id,
  );
  type Eaten = { day: Day; meal: string; at: string; eatenAt: string | null; name: string };
  return read<Eaten>(
    db,
    'food',
    'r.log_date AS day, r.meal_id AS meal, r.logged_at AS at, r.eaten_at AS eatenAt, food.name',
    list,
    'JOIN food ON food.id = r.food_id',
  ).map(({ id, changed, day, meal, at, eatenAt, name }) => {
    const start = eatenAt
      ? Math.min(new Date(`${day}T${eatenAt}:00`).getTime(), now - minute)
      : momentOf(day, at, usualTimes[meal] ?? '12:00', now);
    const nutrients = (inside.get(id) ?? []).flatMap(({ code, amount, unit }) => {
      const as = nutrientNames[code];
      return as ? [[as, amount / perGram[unit]!] as const] : [];
    });
    return {
      kind: 'food',
      id,
      version: Date.parse(changed),
      start,
      end: start + minute,
      title: name,
      meal: Object.hasOwn(usualTimes, meal) ? meal : 'other',
      nutrients: Object.fromEntries(nutrients),
    };
  });
}

/** Workouts, with their sets as a note. Health Connect only has places for how long one took and what it's called. */
function workouts(db: Db, list: string): HealthRecord[] {
  type Done = SetNumbers & { workoutId: string; name: string; tracking: Tracking; weightUnit: WeightUnit | null };
  const sets = groupBy(
    db.getAllSync<Done>(
      `SELECT x.workout_id AS workoutId, e.name, e.tracking, s.weight, s.weight_unit AS weightUnit, s.reps,
              s.distance_m, s.duration_s
       FROM workout_set s
       JOIN workout_exercise x ON x.id = s.workout_exercise_id AND x.deleted_at IS NULL
       JOIN exercise e ON e.id = x.exercise_id
       WHERE s.deleted_at IS NULL AND s.completed_at IS NOT NULL AND s.set_type <> 'warmup'
         AND x.workout_id IN (SELECT value FROM json_each(?))
       ORDER BY x.position, s.position`,
      list,
    ),
    ({ workoutId }) => workoutId,
  );
  const units = getUnits(db);
  type Trained = { name: string; notes: string | null; startedAt: string; finishedAt: string };
  return read<Trained>(
    db,
    'workout',
    'r.name, r.notes, r.started_at AS startedAt, r.finished_at AS finishedAt',
    list,
  ).map(({ id, changed, name, notes, startedAt, finishedAt }) => {
    const lines = [...groupBy(sets.get(id) ?? [], (set) => set.name)].map(
      ([exercise, done]) => `${exercise}: ${done.map((set) => showSet(set.tracking, set, units)).join(', ')}`,
    );
    const start = Date.parse(startedAt);
    return {
      kind: 'workout',
      id,
      version: Date.parse(changed),
      start,
      end: Math.max(Date.parse(finishedAt), start + minute),
      title: name,
      notes: [notes, ...lines].filter(Boolean).join('\n'),
    };
  });
}

/** A number from another app, such as the one of a smart scale: a weight in kg, or body fat in %. */
export type HealthReading = { id: string; at: number; value: number };

/**
 * Takes over the first one of each day that has none here yet, and says how many those were. One that was removed
 * here doesn't come back.
 */
export function takeReadings(db: Db, kind: 'weight' | 'fat', readings: HealthReading[]): number {
  const [table, as] = kind === 'weight' ? ['body_entry', 'weight'] : ['measurement', 'body_fat'];
  const unit = kind === 'weight' ? getUnits(db).weight : '%';
  let added = 0;
  for (const { id, at, value } of [...readings].sort((a, b) => a.at - b.at)) {
    const day = toDay(new Date(at));
    const there = db.getFirstSync(
      `SELECT 1 FROM ${table} WHERE id = ?1 OR (kind = ?2 AND log_date = ?3 AND (deleted_at IS NULL OR id LIKE '${taken}%'))`,
      taken + id,
      as,
      day,
    );
    const shown = kind === 'weight' ? convertWeight(value, 'kg', unit as WeightUnit) : value;
    if (there || !(shown > 0)) continue;
    db.runSync(
      `INSERT INTO ${table} (id, log_date, kind, value, unit, measured_at) VALUES (?, ?, ?, ?, ?, ?)`,
      taken + id,
      day,
      as,
      Math.round(shown * 10) / 10,
      unit,
      new Date(at).toISOString(),
    );
    added++;
  }
  return added;
}

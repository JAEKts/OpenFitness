import type { Estimate } from '../lib/burn.ts';
import { type Day, today } from '../lib/dates.ts';
import type { FoodUnit } from '../lib/portions.ts';
import { groupBy } from '../lib/scale.ts';
import type { SetNumbers, SetType, Tracking } from '../lib/tracking.ts';
import type { DistanceUnit, WeightUnit } from '../lib/units.ts';
import type { WeighIn } from './body.ts';
import { getBurn } from './burn.ts';
import type { Goal } from './goals.ts';
import { loggedDays } from './logged-days.ts';
import { type Measurement, measurementsIn } from './measurements.ts';
import { type About, getAbout, getUnits } from './profile.ts';
import { targetHistory, type Targets } from './targets.ts';
import { dayTargets, getTrainingPlan } from './training-plan.ts';
import { type Db, newId } from './types.ts';
import { waterByDay } from './water.ts';

export type Nutrient = { code: number; name: string; unit: string };
/** How much of a nutrient. `partial` means there's more, because a food or an ingredient doesn't say. */
export type Amount = { amount: number; partial: boolean };
export type EatenFood = {
  id: string;
  day: Day;
  at: string;
  /** When it was eaten, as "18:30", if they said so. */
  eatenAt: string | null;
  meal: string;
  name: string;
  brand: string | null;
  source: string;
  portion: string | null;
  quantity: number;
  amount: number;
  unit: FoodUnit;
  /** By USDA's number for each nutrient. One that isn't here is unknown, which isn't zero. */
  nutrients: Map<number, Amount>;
};
export type DoneSet = SetNumbers & {
  id: string;
  type: SetType;
  weightUnit: WeightUnit | null;
  rpe: number | null;
  at: string;
};
export type DoneExercise = {
  exerciseId: string;
  name: string;
  tracking: Tracking;
  muscles: string | null;
  group: number | null;
  rest: number | null;
  notes: string | null;
  sets: DoneSet[];
};
export type DoneWorkout = {
  id: string;
  name: string;
  day: Day;
  startedAt: string;
  finishedAt: string;
  notes: string | null;
  exercises: DoneExercise[];
};
/** What was logged in a period, for files that other apps and people can read. */
export type Logged = {
  from: Day;
  to: Day;
  about: About;
  unit: WeightUnit;
  distance: DistanceUnit;
  weighIns: (WeighIn & { at: string })[];
  food: EatenFood[];
  /** The nutrients that anything in `food` has, in the usual order. */
  nutrients: Nutrient[];
  workouts: DoneWorkout[];
  notes: { day: Day; note: string }[];
  water: { day: Day; ml: number }[];
  measurements: Measurement[];
  /** The goals and targets you had in that time, oldest first. */
  goals: (Goal & { id: string; from: Day; until: Day | null; targetKg: number | null })[];
  targets: (Targets & { from: Day })[];
  trainingDays: number[] | null;
  targetOn: (day: Day) => Targets | null;
  /** The days with food that count towards what you burn. */
  counting: Set<Day>;
  /** What you burn, as the app saw it on each day. */
  burned: Estimate[];
};

/** How much there is to put in a file. */
export const countLogged = (db: Db, from: Day, to: Day) =>
  db.getFirstSync<{ weighIns: number; foodDays: number; workouts: number }>(
    `SELECT (SELECT count(*) FROM body_entry WHERE kind = 'weight' AND deleted_at IS NULL AND log_date BETWEEN ?1 AND ?2) AS weighIns,
            (SELECT count(DISTINCT log_date) FROM diary_entry WHERE deleted_at IS NULL AND log_date BETWEEN ?1 AND ?2) AS foodDays,
            (SELECT count(*) FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date BETWEEN ?1 AND ?2) AS workouts`,
    from,
    to,
  )!;

/**
 * An id for whoever uses this phone, so files from different days belong to the same person. The first thing
 * that was ever logged has one already. An import can bring in something older later on, so that comes last.
 */
export const personId = (db: Db): string =>
  db.getFirstSync<{ id: string }>(
    `SELECT id FROM (
       SELECT id, created_at FROM goal UNION ALL SELECT id, created_at FROM body_entry
       UNION ALL SELECT id, created_at FROM diary_entry UNION ALL SELECT id, created_at FROM workout)
     ORDER BY id LIKE 'cronometer:%', created_at, id LIMIT 1`,
  )?.id ?? newId(db);

export function getLogged(db: Db, from: Day, to: Day, now: Day = today()): Logged {
  const within = 'deleted_at IS NULL AND log_date BETWEEN ? AND ?';
  const targets = targetHistory(db).filter(({ from: start }) => start <= to);
  const targetOn = dayTargets(db);
  const units = getUnits(db);
  const counting = loggedDays(db, now).filter(({ day, counts }) => counts && day >= from && day <= to);
  return {
    from,
    to,
    about: getAbout(db),
    unit: units.weight,
    distance: units.distance,
    weighIns: db.getAllSync(
      `SELECT id, log_date AS day, value, unit, measured_at AS at FROM body_entry
       WHERE kind = 'weight' AND ${within} ORDER BY log_date`,
      from,
      to,
    ),
    ...eaten(db, from, to),
    workouts: workoutsDone(db, from, to),
    notes: db.getAllSync(
      `SELECT log_date AS day, notes AS note FROM day WHERE notes IS NOT NULL AND ${within} ORDER BY log_date`,
      from,
      to,
    ),
    water: waterByDay(db, from, to),
    measurements: measurementsIn(db, from, to),
    goals: db.getAllSync(
      `SELECT id, kind, rate_pct_week AS rate, starts_on AS "from", ends_on AS until, target_kg AS targetKg FROM goal
       WHERE deleted_at IS NULL AND starts_on <= ? AND coalesce(ends_on, ?) >= ? ORDER BY starts_on, created_at`,
      to,
      to,
      from,
    ),
    // The last ones from before the period still counted when it began.
    targets: targets.slice(
      Math.max(
        0,
        targets.findLastIndex(({ from: start }) => start <= from),
      ),
    ),
    trainingDays: getTrainingPlan(db, to)?.weekdays ?? null,
    targetOn: (day) => targetOn(day).targets,
    counting: new Set(counting.map(({ day }) => day)),
    burned: getBurn(db, to).estimates.filter(({ day }) => day >= from),
  };
}

function eaten(db: Db, from: Day, to: Day): Pick<Logged, 'food' | 'nutrients'> {
  const rows = db.getAllSync<Omit<EatenFood, 'nutrients'> & { foodId: string }>(
    `SELECT d.id, d.log_date AS day, d.logged_at AS at, d.eaten_at AS eatenAt, m.name AS meal, d.food_id AS foodId, f.name, f.brand, f.source,
            p.name AS portion, d.quantity, d.amount, f.basis_unit AS unit
     FROM diary_entry d
     JOIN food f ON f.id = d.food_id
     JOIN meal m ON m.id = d.meal_id
     LEFT JOIN food_portion p ON p.id = d.portion_id
     WHERE d.deleted_at IS NULL AND d.log_date BETWEEN ? AND ?
     ORDER BY d.log_date, m.position, d.created_at, d.rowid`,
    from,
    to,
  );
  const used = JSON.stringify([...new Set(rows.map(({ foodId }) => foodId))]);
  const inFood = groupBy(
    db.getAllSync<{ foodId: string; code: number; per100: number; partial: number }>(
      `SELECT food_id AS foodId, nutrient_id AS code, per_100 AS per100, is_partial AS partial FROM food_nutrient
       WHERE food_id IN (SELECT value FROM json_each(?))`,
      used,
    ),
    ({ foodId }) => foodId,
  );
  return {
    food: rows.map(({ foodId, ...row }) => ({
      ...row,
      nutrients: new Map(
        (inFood.get(foodId) ?? []).map(({ code, per100, partial }) => [
          code,
          { amount: (per100 * row.amount) / 100, partial: partial === 1 },
        ]),
      ),
    })),
    nutrients: db.getAllSync(
      `SELECT id AS code, name, unit FROM nutrient
       WHERE id IN (SELECT nutrient_id FROM food_nutrient WHERE food_id IN (SELECT value FROM json_each(?)))
       ORDER BY position, id`,
      used,
    ),
  };
}

/** Finished workouts with the sets that were ticked, all read at once. */
function workoutsDone(db: Db, from: Day, to: Day): DoneWorkout[] {
  type Row = DoneSet & Omit<DoneExercise, 'sets'> & { workoutId: string; row: string };
  const sets = groupBy(
    db.getAllSync<Row>(
      `SELECT x.workout_id AS workoutId, x.id AS row, x.exercise_id AS exerciseId, e.name, e.tracking,
              (SELECT group_concat(muscle, ', ') FROM exercise_muscle WHERE exercise_id = e.id AND role = 'primary') AS muscles,
              x.superset_group AS "group", x.rest_seconds AS rest, x.notes, s.id, s.set_type AS type, s.weight,
              s.weight_unit AS weightUnit, s.reps, s.distance_m, s.duration_s, s.rpe, s.completed_at AS at
       FROM workout_set s
       JOIN workout_exercise x ON x.id = s.workout_exercise_id AND x.deleted_at IS NULL
       JOIN workout w ON w.id = x.workout_id AND w.deleted_at IS NULL AND w.finished_at IS NOT NULL
       JOIN exercise e ON e.id = x.exercise_id
       WHERE s.deleted_at IS NULL AND s.completed_at IS NOT NULL AND w.log_date BETWEEN ? AND ?
       ORDER BY x.position, s.position`,
      from,
      to,
    ),
    ({ workoutId }) => workoutId,
  );
  const workouts = db.getAllSync<Omit<DoneWorkout, 'exercises'>>(
    `SELECT id, name, log_date AS day, started_at AS startedAt, finished_at AS finishedAt, notes FROM workout
     WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date BETWEEN ? AND ? ORDER BY started_at`,
    from,
    to,
  );
  return workouts.map((workout) => ({
    ...workout,
    exercises: [...groupBy(sets.get(workout.id) ?? [], ({ row }) => row).values()].map((rows) => {
      const { exerciseId, name, tracking, muscles, group, rest, notes } = rows[0]!;
      return { exerciseId, name, tracking, muscles, group, rest, notes, sets: rows };
    }),
  }));
}

/** What a day's food adds up to. A food that doesn't list a nutrient makes that total a "partial" one. */
export function dayTotals(food: EatenFood[], nutrients: Nutrient[]): Map<number, Amount> {
  const totals = new Map<number, Amount>();
  for (const { code } of nutrients) {
    const amounts = food.map((item) => item.nutrients.get(code));
    if (amounts.every((amount) => amount === undefined)) continue;
    totals.set(code, {
      amount: amounts.reduce((sum, amount) => sum + (amount?.amount ?? 0), 0),
      partial: amounts.some((amount) => amount === undefined || amount.partial),
    });
  }
  return totals;
}

import { type Day, today } from '../lib/dates.ts';
import { average, groupBy } from '../lib/scale.ts';
import type { SetNumbers, Tracking } from '../lib/tracking.ts';
import { type Point, smooth } from '../lib/trend.ts';
import type { Units, WeightUnit } from '../lib/units.ts';
import { getBurn } from './burn.ts';
import { getGoal, type Goal } from './goals.ts';
import { loggedDays } from './logged-days.ts';
import { type Measurement, measurementsIn } from './measurements.ts';
import { type About, getAbout, getNetCarbs, getUnits } from './profile.ts';
import { type FoodDay, foodDays, setsByMuscle, weighIns } from './progress.ts';
import type { Targets } from './targets.ts';
import { dayTargets } from './training-plan.ts';
import type { Db } from './types.ts';

export type Lift = {
  name: string;
  tracking: Tracking;
  workouts: number;
  sets: number;
  best: SetNumbers & { weightUnit: WeightUnit | null };
  /** The estimated one-rep max of the first and the last day, in kilograms. Null for one day, or without weights. */
  from: number | null;
  to: number | null;
};

/** A nutrient on an average day. `known` is the share of the calories that came from food which lists it. */
export type NutrientDay = { code: number; name: string; unit: string; amount: number; known: number };

/** One person's numbers over a period: averages, and how they changed. */
export type Summary = {
  from: Day;
  to: Day;
  about: About;
  units: Units;
  goal: Goal | null;
  /** In kilograms: the weigh-ins, and the line through them. */
  weighIns: Point[];
  trend: Point[];
  /** Every day with food that's over, and those that count towards the averages. */
  daysLogged: number;
  food: (FoodDay & { target: number | null })[];
  /** The average of the days that count, of the food and of the targets. Null without any. */
  eaten: Targets | null;
  targets: Targets | null;
  netCarbs: boolean;
  nutrients: NutrientDay[];
  topFoods: { name: string; brand: string | null; times: number; kcal: number }[];
  burn: { kcal: number; low: number; high: number; equation: number; days: number } | null;
  training: { workouts: number; minutes: number | null; lifts: Lift[]; muscles: { muscle: string; sets: number }[] };
  measurements: Measurement[];
};

/** What a US label has to list, next to calories and the big three: fiber, saturated fat, sugar, and so on. */
const onLabels = [291, 606, 269, 601, 307, 306, 301, 303, 328];
/** So it fits on two pages. */
const mostLifts = 6;
const mostFoods = 6;

const means = <T extends Targets>(days: T[]): Targets | null => {
  const mean = (name: keyof Targets) => average(days.map((day) => day[name]))!;
  return days.length === 0
    ? null
    : { kcal: mean('kcal'), protein: mean('protein'), carbs: mean('carbs'), fat: mean('fat') };
};

/** `now` is today, which never counts towards an average because it isn't over yet. */
export function getSummary(db: Db, from: Day, to: Day, now: Day = today()): Summary {
  const within = ({ day }: { day: Day }) => day >= from && day <= to;
  const logged = loggedDays(db, now).filter(within);
  const counting = new Set(logged.flatMap(({ day, counts }) => (counts ? day : [])));
  const netCarbs = getNetCarbs(db);
  const targetOn = dayTargets(db);
  const food = foodDays(db, from, to, netCarbs, counting).filter(({ counts }) => counts);
  const targets = food.map(({ day }) => targetOn(day).targets);
  const weights = weighIns(db).filter(({ day }) => day <= to);
  const { estimates, equation } = getBurn(db, to);
  const burn = estimates.at(-1);

  return {
    from,
    to,
    about: getAbout(db),
    units: getUnits(db),
    goal: getGoal(db),
    weighIns: weights.filter(within),
    trend: smooth(weights).filter(within),
    daysLogged: logged.length,
    food: food.map((day, i) => ({ ...day, target: targets[i]?.kcal ?? null })),
    eaten: means(food),
    targets: means(targets.filter((target) => target !== null)),
    netCarbs,
    ...nutrientsOf(db, [...counting]),
    burn:
      burn && equation !== null && food.length > 0
        ? { kcal: burn.burn, low: burn.low, high: burn.high, equation, days: estimates.length }
        : null,
    training: { ...workoutsIn(db, from, to), lifts: liftsIn(db, from, to), muscles: setsByMuscle(db, from, to) },
    measurements: measurementsIn(db, from, to),
  };
}

/** The average day's nutrients, and the foods that brought the most calories. */
function nutrientsOf(db: Db, days: Day[]): Pick<Summary, 'nutrients' | 'topFoods'> {
  const eaten = `
    FROM diary_entry d JOIN food f ON f.id = d.food_id
    LEFT JOIN food_nutrient e ON e.food_id = d.food_id AND e.nutrient_id = 208
    WHERE d.deleted_at IS NULL AND d.log_date IN (SELECT value FROM json_each(?))`;
  const list = JSON.stringify(days);
  const kcal = db.getFirstSync<{ sum: number | null }>(`SELECT sum(e.per_100 * d.amount / 100) AS sum ${eaten}`, list)!;
  const rows = db.getAllSync<{ code: number; name: string; unit: string; total: number; known: number | null }>(
    `SELECT t.id AS code, t.name, t.unit, sum(n.per_100 * d.amount / 100) AS total,
            sum(CASE WHEN n.is_partial = 0 THEN e.per_100 * d.amount / 100 END) AS known
     FROM diary_entry d
     JOIN food_nutrient n ON n.food_id = d.food_id AND n.nutrient_id IN (SELECT value FROM json_each(?))
     JOIN nutrient t ON t.id = n.nutrient_id
     LEFT JOIN food_nutrient e ON e.food_id = d.food_id AND e.nutrient_id = 208
     WHERE d.deleted_at IS NULL AND d.log_date IN (SELECT value FROM json_each(?))
     GROUP BY t.id`,
    JSON.stringify(onLabels),
    list,
  );
  return {
    nutrients: onLabels.flatMap((code) => {
      const row = rows.find((row) => row.code === code);
      if (!row || !kcal.sum) return [];
      const { name, unit, total, known } = row;
      return { code, name, unit, amount: total / days.length, known: Math.min(1, (known ?? 0) / kcal.sum) };
    }),
    // An older version of a food you changed is still the same food.
    topFoods: db.getAllSync(
      `SELECT f.name, f.brand, count(*) AS times, sum(e.per_100 * d.amount / 100) / ? AS kcal ${eaten}
       GROUP BY coalesce(f.replaced_by, f.id) HAVING kcal > 0 ORDER BY kcal DESC, f.name LIMIT ${mostFoods}`,
      Math.max(1, days.length),
      list,
    ),
  };
}

/** How many workouts, and how long they took where that's known. */
const workoutsIn = (db: Db, from: Day, to: Day) =>
  db.getFirstSync<{ workouts: number; minutes: number | null }>(
    `SELECT count(*) AS workouts,
            avg(CASE WHEN finished_at > started_at THEN (julianday(finished_at) - julianday(started_at)) * 1440 END) AS minutes
     FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date BETWEEN ? AND ?`,
    from,
    to,
  )!;

/** The exercises done most, with the best set of each. */
function liftsIn(db: Db, from: Day, to: Day): Lift[] {
  const top = db.getAllSync<Omit<Lift, 'best' | 'from' | 'to'> & Lift['best'] & { id: string }>(
    `WITH done AS (
       SELECT v.exercise_id, v.workout_id, s.weight, s.weight_unit, s.reps, s.distance_m, s.duration_s,
              row_number() OVER (PARTITION BY v.exercise_id
                ORDER BY coalesce(v.weight_kg, 0) DESC, s.reps DESC, s.distance_m DESC, s.duration_s DESC) AS place
       FROM v_set v JOIN workout_set s ON s.id = v.set_id WHERE v.log_date BETWEEN ? AND ?)
     SELECT e.id, e.name, e.tracking, count(DISTINCT done.workout_id) AS workouts, count(*) AS sets,
            max(CASE place WHEN 1 THEN weight END) AS weight, max(CASE place WHEN 1 THEN weight_unit END) AS weightUnit,
            max(CASE place WHEN 1 THEN reps END) AS reps, max(CASE place WHEN 1 THEN distance_m END) AS distance_m,
            max(CASE place WHEN 1 THEN duration_s END) AS duration_s
     FROM done JOIN exercise e ON e.id = done.exercise_id
     GROUP BY e.id ORDER BY workouts DESC, sets DESC, e.name LIMIT ${mostLifts}`,
    from,
    to,
  );
  const strength = groupBy(
    db.getAllSync<{ id: string; day: Day; kg: number }>(
      `SELECT exercise_id AS id, log_date AS day, max(e1rm_kg) AS kg FROM v_set
       WHERE e1rm_kg IS NOT NULL AND log_date BETWEEN ? AND ? GROUP BY exercise_id, log_date ORDER BY log_date`,
      from,
      to,
    ),
    ({ id }) => id,
  );
  return top.map(({ id, name, tracking, workouts, sets, ...best }) => {
    const days = strength.get(id) ?? [];
    const [from, to] = days.length > 1 ? [days[0]!.kg, days.at(-1)!.kg] : [null, null];
    return { name, tracking, workouts, sets, best, from, to };
  });
}

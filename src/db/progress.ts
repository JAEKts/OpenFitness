import type { Day } from '../lib/dates.ts';
import type { Lift } from '../lib/strength.ts';
import type { Point } from '../lib/trend.ts';
import type { Db } from './types.ts';

/** What the charts are drawn from. Days are left out when there's nothing on them. */

export type FoodDay = {
  day: Day;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Not for today, which isn't over yet, and not for a day that's left out. */
  counts: boolean;
};

/** `counting` are the days that count, from `loggedDays`. */
export function foodDays(db: Db, from: Day, to: Day, net: boolean, counting: ReadonlySet<Day>): FoodDay[] {
  const sum = (code: number) =>
    `coalesce(sum(CASE WHEN n.nutrient_id = ${code} THEN n.per_100 * d.amount / 100 END), 0)`;
  const rows = db.getAllSync<Omit<FoodDay, 'counts'>>(
    `SELECT day, sum(kcal) AS kcal, sum(protein) AS protein, sum(carbs) AS carbs, sum(fat) AS fat
     FROM (SELECT d.log_date AS day, ${sum(208)} AS kcal, ${sum(203)} AS protein, ${sum(204)} AS fat,
                  max(0, ${sum(205)} ${net ? `- ${sum(291)}` : ''}) AS carbs
           FROM diary_entry d JOIN food_nutrient n ON n.food_id = d.food_id AND n.nutrient_id IN (203, 204, 205, 208, 291)
           WHERE d.deleted_at IS NULL AND d.log_date BETWEEN ? AND ?
           GROUP BY d.id)
     GROUP BY day ORDER BY day`,
    from,
    to,
  );
  return rows.map((row) => ({ ...row, counts: counting.has(row.day) }));
}

/** Every weigh-in, in kilograms. */
export function weighIns(db: Db): Point[] {
  return db.getAllSync<Point>(
    `SELECT log_date AS day, value_metric AS value FROM body_entry
     WHERE kind = 'weight' AND deleted_at IS NULL ORDER BY log_date`,
  );
}

export type TrainingDay = { day: Day; workouts: number; volumeKg: number };

export function trainingDays(db: Db, from: Day, to: Day): TrainingDay[] {
  return db.getAllSync<TrainingDay>(
    `SELECT w.log_date AS day, count(*) AS workouts,
            coalesce(sum((SELECT sum(volume_kg) FROM v_set WHERE workout_id = w.id)), 0) AS volumeKg
     FROM workout w
     WHERE w.deleted_at IS NULL AND w.finished_at IS NOT NULL AND w.log_date BETWEEN ? AND ?
     GROUP BY w.log_date ORDER BY w.log_date`,
    from,
    to,
  );
}

/** Working sets for each muscle, most first. A set counts half for the muscles that only help. */
export function setsByMuscle(db: Db, from: Day, to: Day): { muscle: string; sets: number }[] {
  return db.getAllSync(
    `SELECT m.muscle, sum(CASE m.role WHEN 'primary' THEN 1 ELSE 0.5 END) AS sets
     FROM v_set v
     JOIN exercise e ON e.id = v.exercise_id AND e.kind = 'strength'
     JOIN exercise_muscle m ON m.exercise_id = v.exercise_id
     WHERE v.log_date BETWEEN ? AND ?
     GROUP BY m.muscle ORDER BY sets DESC, m.muscle`,
    from,
    to,
  );
}

/** The best estimated one-rep max of every day, for each key lift. */
export function keyLiftBests(db: Db): Lift[] {
  return db.getAllSync<Lift>(
    `SELECT v.exercise_id AS exerciseId, v.log_date AS day, max(v.e1rm_kg) AS kg
     FROM v_set v JOIN exercise e ON e.id = v.exercise_id AND e.is_key_lift = 1 AND e.deleted_at IS NULL
     WHERE v.e1rm_kg IS NOT NULL
     GROUP BY v.exercise_id, v.log_date ORDER BY v.log_date`,
  );
}

/** One exercise in one workout. Null where the exercise doesn't have that number. */
export type ExerciseDay = {
  day: Day;
  oneRepMax: number | null;
  heaviest: number | null;
  volume: number | null;
  mostReps: number | null;
  allReps: number | null;
  longest: number | null;
  distance: number | null;
};

export function exerciseDays(db: Db, id: string): ExerciseDay[] {
  return db.getAllSync<ExerciseDay>(
    `SELECT w.log_date AS day, max(v.e1rm_kg) AS oneRepMax, max(v.weight_kg) AS heaviest, sum(v.volume_kg) AS volume,
            max(v.reps) AS mostReps, sum(v.reps) AS allReps, max(s.duration_s) AS longest,
            sum(s.distance_m) AS distance
     FROM v_set v
     JOIN workout_set s ON s.id = v.set_id
     JOIN workout w ON w.id = v.workout_id AND w.finished_at IS NOT NULL
     WHERE v.exercise_id = ?
     GROUP BY w.id ORDER BY w.started_at`,
    id,
  );
}

/** The first day with anything on it, or null for an empty app. */
export function firstDay(db: Db): Day | null {
  return db.getFirstSync<{ day: Day | null }>(
    `SELECT min(day) AS day FROM (
       SELECT min(log_date) AS day FROM diary_entry WHERE deleted_at IS NULL
       UNION ALL SELECT min(log_date) FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL
       UNION ALL SELECT min(log_date) FROM body_entry WHERE deleted_at IS NULL AND kind = 'weight')`,
  )!.day;
}

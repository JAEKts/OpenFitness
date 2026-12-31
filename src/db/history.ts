import type { LoggedExercise } from './sets.ts';
import { now, type Db } from './types.ts';
import { type WorkoutSummary, workoutColumns } from './workouts.ts';

/** Every finished workout, newest first, with its working sets and total weight lifted. */
export function pastWorkouts(db: Db): WorkoutSummary[] {
  return db.getAllSync<WorkoutSummary>(
    `SELECT ${workoutColumns}, coalesce(t.sets, 0) AS sets, coalesce(t.volumeKg, 0) AS volumeKg
     FROM workout w
     LEFT JOIN (SELECT workout_id, count(*) AS sets, sum(volume_kg) AS volumeKg FROM v_set GROUP BY workout_id) t
       ON t.workout_id = w.id
     WHERE w.deleted_at IS NULL AND w.finished_at IS NOT NULL
     ORDER BY w.started_at DESC`,
  );
}

/**
 * The exercises in each workout that beat everything before them: a heavier weight, a higher
 * estimated one-rep max, or for other exercises more reps, more time or more distance. The first
 * time you do an exercise there's nothing to beat, so it doesn't count.
 *
 * With `workoutId`, only that workout's exercises are looked at, which is quicker.
 */
export function records(db: Db, workoutId?: string): Map<string, Set<string>> {
  const measures = ['weight', 'strength', 'reps', 'seconds', 'metres'];
  const earlier = (column: string) =>
    `max(${column}) OVER (PARTITION BY exercise_id ORDER BY started_at
                          ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS old_${column}`;
  // The small margin keeps kilograms worked out from pounds from beating themselves by a rounding error.
  const beaten = (column: string) => `${column} > old_${column} + 0.001`;
  const rows = db.getAllSync<{ workoutId: string; exerciseId: string }>(
    `WITH best AS (
       SELECT v.workout_id, v.exercise_id, w.started_at,
              max(v.weight_kg) AS weight, max(v.e1rm_kg) AS strength,
              max(CASE WHEN coalesce(v.weight_kg, 0) = 0 THEN v.reps END) AS reps,
              max(s.duration_s) AS seconds, max(s.distance_m) AS metres
       FROM v_set v
       JOIN workout_set s ON s.id = v.set_id
       JOIN workout w ON w.id = v.workout_id
       WHERE w.finished_at IS NOT NULL ${
         workoutId ? 'AND v.exercise_id IN (SELECT exercise_id FROM workout_exercise WHERE workout_id = ?)' : ''
       }
       GROUP BY v.workout_id, v.exercise_id)
     SELECT workout_id AS workoutId, exercise_id AS exerciseId
     FROM (SELECT *, ${measures.map(earlier).join(', ')} FROM best)
     WHERE ${measures.map(beaten).join(' OR ')}`,
    ...(workoutId ? [workoutId] : []),
  );
  const found = new Map<string, Set<string>>();
  for (const { workoutId, exerciseId } of rows) {
    found.set(workoutId, (found.get(workoutId) ?? new Set()).add(exerciseId));
  }
  return found;
}

type Best = Record<'weight' | 'strength' | 'reps' | 'seconds' | 'metres', number | null>;

/**
 * The sets of one exercise in a workout that beat everything before them, as in `records`, but one by one. That goes
 * for sets of the same workout too, so a record that's beaten right away still was one.
 */
export function recordSets(db: Db, workoutId: string, { exerciseId, sets }: LoggedExercise): Set<string> {
  const best = db.getFirstSync<Best>(
    `SELECT max(v.weight_kg) AS weight, max(v.e1rm_kg) AS strength,
            max(CASE WHEN coalesce(v.weight_kg, 0) = 0 THEN v.reps END) AS reps,
            max(s.duration_s) AS seconds, max(s.distance_m) AS metres
     FROM v_set v JOIN workout_set s ON s.id = v.set_id JOIN workout w ON w.id = v.workout_id
     WHERE v.exercise_id = ? AND w.finished_at IS NOT NULL AND w.id <> ?
       AND w.started_at < coalesce((SELECT started_at FROM workout WHERE id = ?), ?)`,
    exerciseId,
    workoutId,
    workoutId,
    now(),
  )!;
  const beats = new Set<string>();
  const rows = db.getAllSync<Best & { id: string }>(
    `SELECT v.set_id AS id, v.weight_kg AS weight, v.e1rm_kg AS strength,
            CASE WHEN coalesce(v.weight_kg, 0) = 0 THEN v.reps END AS reps,
            s.duration_s AS seconds, s.distance_m AS metres
     FROM v_set v JOIN workout_set s ON s.id = v.set_id
     WHERE v.workout_id = ? AND v.exercise_id = ? ORDER BY s.completed_at, s.position`,
    workoutId,
    exerciseId,
  );
  for (const { id, ...row } of rows) {
    for (const [name, value] of Object.entries(row) as [keyof Best, number | null][]) {
      const old = best[name];
      if (value === null) continue;
      // The first time you do an exercise there's nothing to beat.
      if (old !== null && value > old + 0.001 && sets.some((set) => set.id === id)) beats.add(id);
      if (old !== null && value > old) best[name] = value;
    }
  }
  return beats;
}

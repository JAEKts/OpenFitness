import type { Day } from '../lib/dates.ts';
import type { Filed } from '../lib/muscles.ts';
import type { Tracking } from '../lib/tracking.ts';
import type { LoggedSet } from './sets.ts';
import { newId, type Db } from './types.ts';

export type Exercise = Filed & {
  id: string;
  name: string;
  tracking: Tracking;
  equipment: string | null;
  /** How many workouts it has been in. */
  timesUsed: number;
};

export function allExercises(db: Db): Exercise[] {
  return db.getAllSync<Exercise>(
    `SELECT e.id, e.name, e.tracking, e.kind, e.equipment,
            (SELECT group_concat(m.muscle, ', ') FROM exercise_muscle m
             WHERE m.exercise_id = e.id AND m.role = 'primary') AS muscles,
            (SELECT count(*) FROM workout_exercise we JOIN workout w ON w.id = we.workout_id
             WHERE we.exercise_id = e.id AND we.deleted_at IS NULL AND w.deleted_at IS NULL) AS timesUsed
     FROM exercise e WHERE e.deleted_at IS NULL ORDER BY e.name COLLATE NOCASE`,
  );
}

/** An exercise of your own. `muscle` files it under a group, and can be left out. */
export function createExercise(db: Db, name: string, tracking: Tracking, muscle?: string | null): string {
  const id = newId(db);
  const kind = tracking === 'distance_duration' ? 'cardio' : 'strength';
  db.runSync('INSERT INTO exercise (id, name, tracking, kind) VALUES (?, ?, ?, ?)', id, name, tracking, kind);
  if (muscle) {
    db.runSync("INSERT INTO exercise_muscle (exercise_id, muscle, role) VALUES (?, ?, 'primary')", id, muscle);
  }
  return id;
}

export type ExerciseDetail = {
  id: string;
  name: string;
  tracking: Tracking;
  instructions: string | null;
  primary: string | null;
  secondary: string | null;
  /** Counts towards the strength line: 1 or 0. */
  isKeyLift: number;
};

export function getExercise(db: Db, id: string): ExerciseDetail | null {
  const muscles = (role: string) =>
    `(SELECT group_concat(muscle, ', ') FROM exercise_muscle WHERE exercise_id = e.id AND role = '${role}')`;
  return db.getFirstSync<ExerciseDetail>(
    `SELECT e.id, e.name, e.tracking, e.instructions, ${muscles('primary')} AS "primary",
            ${muscles('secondary')} AS secondary, e.is_key_lift AS isKeyLift
     FROM exercise e WHERE e.id = ? AND e.deleted_at IS NULL`,
    id,
  );
}

/** Your key lifts are the ones you want to get stronger at. Together they make the strength line. */
export function setKeyLift(db: Db, id: string, on: boolean) {
  db.runSync('UPDATE exercise SET is_key_lift = ? WHERE id = ?', on ? 1 : 0, id);
}

/** Whether there's anything to pick key lifts from. */
export const hasPossibleKeyLifts = (db: Db): boolean =>
  db.getFirstSync('SELECT 1 FROM v_set WHERE e1rm_kg IS NOT NULL LIMIT 1') !== null;

/** What you've lifted heavy enough to tell your strength by, the ones you do most first. */
export function possibleKeyLifts(db: Db): { id: string; name: string; isKeyLift: number; times: number }[] {
  return db.getAllSync(
    `SELECT e.id, e.name, e.is_key_lift AS isKeyLift, count(DISTINCT v.workout_id) AS times
     FROM v_set v JOIN exercise e ON e.id = v.exercise_id AND e.deleted_at IS NULL
     WHERE v.e1rm_kg IS NOT NULL
     GROUP BY e.id ORDER BY times DESC, e.name COLLATE NOCASE`,
  );
}

export type PastSets = { id: string; workoutId: string; workoutName: string; day: Day; sets: LoggedSet[] };

/** Every time you've done an exercise, newest first, with the sets of each. */
export function pastSets(db: Db, exerciseId: string): PastSets[] {
  const rows = db.getAllSync<
    Omit<LoggedSet, 'done'> & { row: string; workoutId: string; workoutName: string; day: Day }
  >(
    `SELECT we.id AS row, w.id AS workoutId, w.name AS workoutName, w.log_date AS day,
            s.id, s.set_type AS type, s.weight, s.weight_unit AS weightUnit, s.reps, s.distance_m, s.duration_s
     FROM workout_exercise we
     JOIN workout w ON w.id = we.workout_id AND w.deleted_at IS NULL AND w.finished_at IS NOT NULL
     JOIN workout_set s ON s.workout_exercise_id = we.id AND s.deleted_at IS NULL AND s.completed_at IS NOT NULL
     WHERE we.exercise_id = ? AND we.deleted_at IS NULL
     ORDER BY w.started_at DESC, we.position, s.position`,
    exerciseId,
  );
  const past: PastSets[] = [];
  for (const { row, workoutId, workoutName, day, ...set } of rows) {
    if (past.at(-1)?.id !== row) past.push({ id: row, workoutId, workoutName, day, sets: [] });
    past.at(-1)!.sets.push({ ...set, done: true });
  }
  return past;
}

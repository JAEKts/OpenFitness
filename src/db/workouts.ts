import type { Day } from '../lib/dates.ts';
import type { SetField, SetNumbers, Tracking } from '../lib/tracking.ts';
import type { WeightUnit } from '../lib/units.ts';
import { newId, now, type Db } from './types.ts';

export type Workout = {
  id: string;
  name: string;
  day: Day;
  startedAt: string;
  finishedAt: string | null;
};
export type LoggedSet = SetNumbers & { id: string; weightUnit: WeightUnit | null; done: boolean };
export type LoggedExercise = {
  id: string;
  exerciseId: string;
  name: string;
  tracking: Tracking;
  sets: LoggedSet[];
};
export type WorkoutSummary = Workout & { sets: number; exercises: number; volumeKg: number };
export type Exercise = {
  id: string;
  name: string;
  tracking: Tracking;
  equipment: string | null;
  muscles: string | null;
  timesUsed: number;
};

const workoutColumns = `w.id, w.name, w.log_date AS day, w.started_at AS startedAt, w.finished_at AS finishedAt`;

export function getWorkout(db: Db, id: string): Workout | null {
  return db.getFirstSync<Workout>(
    `SELECT ${workoutColumns} FROM workout w WHERE w.id = ? AND w.deleted_at IS NULL`,
    id,
  );
}

export function currentWorkout(db: Db): Workout | null {
  return db.getFirstSync<Workout>(
    `SELECT ${workoutColumns} FROM workout w
     WHERE w.finished_at IS NULL AND w.deleted_at IS NULL ORDER BY w.started_at DESC LIMIT 1`,
  );
}

/** Starts an empty workout, or returns the one already running. */
export function startWorkout(db: Db, day: Day, name: string): string {
  const running = currentWorkout(db);
  if (running) return running.id;
  const id = newId(db);
  db.runSync('INSERT INTO workout (id, name, log_date, started_at) VALUES (?, ?, ?, ?)', id, name, day, now());
  return id;
}

const summary = `
  SELECT ${workoutColumns},
         (SELECT count(*) FROM v_set v WHERE v.workout_id = w.id) AS sets,
         (SELECT count(DISTINCT v.exercise_id) FROM v_set v WHERE v.workout_id = w.id) AS exercises,
         (SELECT coalesce(sum(v.volume_kg), 0) FROM v_set v WHERE v.workout_id = w.id) AS volumeKg
  FROM workout w WHERE w.deleted_at IS NULL`;

export function workoutsOn(db: Db, day: Day): WorkoutSummary[] {
  return db.getAllSync<WorkoutSummary>(`${summary} AND w.log_date = ? ORDER BY w.started_at`, day);
}

export function recentWorkouts(db: Db, limit = 20): WorkoutSummary[] {
  return db.getAllSync<WorkoutSummary>(
    `${summary} AND w.finished_at IS NOT NULL ORDER BY w.log_date DESC, w.started_at DESC LIMIT ?`,
    limit,
  );
}

export function getExercises(db: Db, workoutId: string): LoggedExercise[] {
  const exercises = db.getAllSync<Omit<LoggedExercise, 'sets'>>(
    `SELECT we.id, we.exercise_id AS exerciseId, e.name, e.tracking
     FROM workout_exercise we JOIN exercise e ON e.id = we.exercise_id
     WHERE we.workout_id = ? AND we.deleted_at IS NULL ORDER BY we.position`,
    workoutId,
  );
  const sets = db.getAllSync<Omit<LoggedSet, 'done'> & { exerciseRow: string; done: number }>(
    `SELECT s.id, s.workout_exercise_id AS exerciseRow, s.weight, s.weight_unit AS weightUnit, s.reps,
            s.distance_m, s.duration_s, s.completed_at IS NOT NULL AS done
     FROM workout_set s JOIN workout_exercise we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? AND s.deleted_at IS NULL AND we.deleted_at IS NULL ORDER BY s.position`,
    workoutId,
  );
  return exercises.map((exercise) => ({
    ...exercise,
    sets: sets
      .filter((set) => set.exerciseRow === exercise.id)
      .map(({ exerciseRow: _, done, ...set }) => ({ ...set, done: done === 1 })),
  }));
}

/** Adds an exercise to the end of a workout, with one empty set ready to fill in. */
export function addExercise(db: Db, workoutId: string, exerciseId: string): string {
  const id = newId(db);
  db.runSync(
    `INSERT INTO workout_exercise (id, workout_id, exercise_id, position)
     VALUES (?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM workout_exercise WHERE workout_id = ?))`,
    id,
    workoutId,
    exerciseId,
    workoutId,
  );
  addSet(db, id);
  return id;
}

/** A new set starts with the numbers from the set before it, since most sets repeat. */
export function addSet(db: Db, workoutExerciseId: string): string {
  const id = newId(db);
  const last = db.getFirstSync<SetNumbers & { position: number; weight_unit: WeightUnit | null }>(
    `SELECT position, weight, weight_unit, reps, distance_m, duration_s FROM workout_set
     WHERE workout_exercise_id = ? AND deleted_at IS NULL ORDER BY position DESC LIMIT 1`,
    workoutExerciseId,
  );
  db.runSync(
    `INSERT INTO workout_set
       (id, workout_exercise_id, position, weight, weight_unit, reps, distance_m, duration_s)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workoutExerciseId,
    (last?.position ?? 0) + 1,
    last?.weight ?? null,
    last?.weight_unit ?? null,
    last?.reps ?? null,
    last?.distance_m ?? null,
    last?.duration_s ?? null,
  );
  return id;
}

export function saveSetValue(db: Db, setId: string, field: SetField, value: number | null, unit: WeightUnit) {
  if (field === 'weight') {
    db.runSync(
      'UPDATE workout_set SET weight = ?, weight_unit = ? WHERE id = ?',
      value,
      value === null ? null : unit,
      setId,
    );
  } else {
    db.runSync(`UPDATE workout_set SET ${field} = ? WHERE id = ?`, value, setId);
  }
}

export function tickSet(db: Db, setId: string, done: boolean) {
  db.runSync('UPDATE workout_set SET completed_at = ? WHERE id = ?', done ? now() : null, setId);
}

export function removeSet(db: Db, setId: string) {
  db.runSync('UPDATE workout_set SET deleted_at = ? WHERE id = ?', now(), setId);
}

export function removeExercise(db: Db, workoutExerciseId: string) {
  db.runSync('UPDATE workout_exercise SET deleted_at = ? WHERE id = ?', now(), workoutExerciseId);
}

/** Leaves out sets that were never ticked, and any exercise left with none. */
export function finishWorkout(db: Db, id: string) {
  const at = now();
  db.runSync(
    `UPDATE workout_set SET deleted_at = ? WHERE completed_at IS NULL AND deleted_at IS NULL
       AND workout_exercise_id IN (SELECT id FROM workout_exercise WHERE workout_id = ?)`,
    at,
    id,
  );
  db.runSync(
    `UPDATE workout_exercise SET deleted_at = ? WHERE workout_id = ? AND deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM workout_set s
                       WHERE s.workout_exercise_id = workout_exercise.id AND s.deleted_at IS NULL)`,
    at,
    id,
  );
  db.runSync('UPDATE workout SET finished_at = ? WHERE id = ?', at, id);
}

export function discardWorkout(db: Db, id: string) {
  db.runSync('UPDATE workout SET deleted_at = ? WHERE id = ?', now(), id);
}

export function allExercises(db: Db): Exercise[] {
  return db.getAllSync<Exercise>(
    `SELECT e.id, e.name, e.tracking, e.equipment,
            (SELECT group_concat(m.muscle, ', ') FROM exercise_muscle m
             WHERE m.exercise_id = e.id AND m.role = 'primary') AS muscles,
            (SELECT count(*) FROM workout_exercise we JOIN workout w ON w.id = we.workout_id
             WHERE we.exercise_id = e.id AND we.deleted_at IS NULL AND w.deleted_at IS NULL) AS timesUsed
     FROM exercise e WHERE e.deleted_at IS NULL`,
  );
}

export function createExercise(db: Db, name: string, tracking: Tracking): string {
  const id = newId(db);
  db.runSync('INSERT INTO exercise (id, name, tracking) VALUES (?, ?, ?)', id, name, tracking);
  return id;
}

import { addDays, type Day, type Month } from '../lib/dates.ts';
import { copyExercises, getExercises, type LoggedSet } from './sets.ts';
import { getSettings } from './settings.ts';
import { newId, now, type Db } from './types.ts';

export type Workout = {
  id: string;
  name: string;
  day: Day;
  startedAt: string;
  finishedAt: string | null;
  templateId: string | null;
  notes: string | null;
};
export type WorkoutSummary = Workout & { sets: number; volumeKg: number };

/** For any query with `workout w` in it. */
export const workoutColumns = `w.id, w.name, w.log_date AS day, w.started_at AS startedAt, w.finished_at AS finishedAt,
  w.template_id AS templateId, w.notes`;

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

export const hasWorkouts = (db: Db) =>
  db.getFirstSync('SELECT 1 FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL LIMIT 1') !== null;

/** Workouts a week over the last four weeks, or null when the log doesn't go back that far. */
export function usualWorkouts(db: Db, day: Day): number | null {
  const from = addDays(day, -28);
  const { first, count } = db.getFirstSync<{ first: Day | null; count: number }>(
    `SELECT min(log_date) AS first, count(CASE WHEN log_date > ? THEN 1 END) AS count
     FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date <= ?`,
    from,
    day,
  )!;
  return first !== null && first <= from ? Math.round(count / 4) : null;
}

/** What to start with: nothing, a template, or a workout you've done before. */
export type StartFrom = { holder: 'template' | 'workout'; id: string };

/** Starts a workout, or returns the one already running. */
export function startWorkout(db: Db, day: Day, name: string, from?: StartFrom): string {
  const running = currentWorkout(db);
  if (running) return running.id;
  const id = newId(db);
  const template = from?.holder === 'template' ? from.id : null;
  db.runSync(
    'INSERT INTO workout (id, name, log_date, started_at, template_id) VALUES (?, ?, ?, ?, ?)',
    id,
    name,
    day,
    now(),
    template,
  );
  if (from) copyExercises(db, from.holder, from.id, 'workout', id);
  return id;
}

const summary = `
  SELECT ${workoutColumns},
         (SELECT count(*) FROM v_set v WHERE v.workout_id = w.id) AS sets,
         (SELECT coalesce(sum(v.volume_kg), 0) FROM v_set v WHERE v.workout_id = w.id) AS volumeKg
  FROM workout w WHERE w.deleted_at IS NULL`;

/** Workouts on one day, with what was done in each. The one in progress is included. */
export function workoutsOn(db: Db, day: Day): WorkoutSummary[] {
  return db.getAllSync<WorkoutSummary>(`${summary} AND w.log_date = ? ORDER BY w.started_at`, day);
}

/** The days of a month with a finished workout. */
export const daysWithWorkouts = (db: Db, month: Month): Day[] =>
  db
    .getAllSync<{ day: Day }>(
      `SELECT DISTINCT log_date AS day FROM workout
        WHERE log_date LIKE ? AND finished_at IS NOT NULL AND deleted_at IS NULL`,
      `${month}-%`,
    )
    .map(({ day }) => day);

export function getSummary(db: Db, id: string): WorkoutSummary | null {
  return db.getFirstSync<WorkoutSummary>(`${summary} AND w.id = ?`, id);
}

/** The last workout from a template, or with its name. */
export function lastOf(db: Db, templateId: string, name: string): WorkoutSummary | null {
  return db.getFirstSync<WorkoutSummary>(
    `${summary} AND w.finished_at IS NOT NULL AND (w.template_id = ? OR w.name = ? COLLATE NOCASE)
     ORDER BY w.started_at DESC LIMIT 1`,
    templateId,
    name,
  );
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

/** A note about a whole workout. Null takes it away. */
export const noteWorkout = (db: Db, id: string, note: string | null) =>
  db.runSync('UPDATE workout SET notes = ? WHERE id = ?', note, id);

/** Sets when a workout was and how long it took. */
export function moveWorkout(db: Db, id: string, { day, start, minutes }: { day: Day; start: Date; minutes: number }) {
  db.runSync(
    'UPDATE workout SET log_date = ?, started_at = ?, finished_at = ? WHERE id = ?',
    day,
    start.toISOString(),
    new Date(start.getTime() + minutes * 60_000).toISOString(),
    id,
  );
}

/** When the latest workout started, to guess when the others did. */
export const lastStart = (db: Db): string | null =>
  db.getFirstSync<{ at: string }>(
    'SELECT started_at AS at FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL ORDER BY started_at DESC',
  )?.at ?? null;

/** Adds a workout from a day gone by, for ticking off what you did. It counts as finished from the start. */
export function logWorkout(db: Db, day: Day, name: string, start: Date, from?: StartFrom): string {
  const id = newId(db);
  db.runSync(
    'INSERT INTO workout (id, name, log_date, started_at, finished_at, template_id) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    name,
    day,
    start.toISOString(),
    new Date(start.getTime() + 60 * 60_000).toISOString(),
    from?.holder === 'template' ? from.id : null,
  );
  if (from) copyExercises(db, from.holder, from.id, 'workout', id);
  return id;
}

export function renameWorkout(db: Db, id: string, name: string) {
  db.runSync('UPDATE workout SET name = ? WHERE id = ?', name, id);
}

/** Discards the workout in progress, or deletes a finished one. */
export function removeWorkout(db: Db, id: string) {
  db.runSync('UPDATE workout SET deleted_at = ? WHERE id = ?', now(), id);
}

/**
 * The sets you did the last time you did this exercise, in order. `before` leaves out the workout
 * you're looking at and anything after it. In the settings, people can ask for the last time with the same
 * template. If there was none, any other workout does.
 */
export function lastTime(db: Db, exerciseId: string, before: Workout): LoggedSet[] {
  const wantsTemplate = before.templateId !== null && getSettings(db).lastTime === 'template';
  const row = db.getFirstSync<{ workoutId: string; id: string }>(
    `SELECT w.id AS workoutId, we.id FROM workout_exercise we JOIN workout w ON w.id = we.workout_id
       LEFT JOIN template t ON t.id = ?
     WHERE we.exercise_id = ? AND we.deleted_at IS NULL AND w.deleted_at IS NULL
       AND w.finished_at IS NOT NULL AND w.started_at < ?
       AND EXISTS (SELECT 1 FROM workout_set s WHERE s.workout_exercise_id = we.id
                   AND s.completed_at IS NOT NULL AND s.deleted_at IS NULL)
     ORDER BY coalesce(w.template_id = t.id OR w.name = t.name COLLATE NOCASE, 0) DESC, w.started_at DESC, we.position
     LIMIT 1`,
    wantsTemplate ? before.templateId : null,
    exerciseId,
    before.startedAt,
  );
  if (!row) return [];
  const exercise = getExercises(db, 'workout', row.workoutId).find(({ id }) => id === row.id);
  return exercise?.sets.filter((set) => set.done) ?? [];
}

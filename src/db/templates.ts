import type { Day } from '../lib/dates.ts';
import { showSet } from '../lib/set-summary.ts';
import type { Tracking } from '../lib/tracking.ts';
import {
  addExercise,
  addSet,
  changeSetType,
  copyExercises,
  getExercises,
  lineUp,
  type LoggedSet,
  saveNumbers,
  setRest,
} from './sets.ts';
import { newId, now, type Db } from './types.ts';

export type Template = {
  id: string;
  name: string;
  /** The last day you did a workout from this template, or one with the same name. */
  lastDay: Day | null;
};

const columns = `t.id, t.name,
  (SELECT max(w.log_date) FROM workout w WHERE w.deleted_at IS NULL AND w.finished_at IS NOT NULL
     AND (w.template_id = t.id OR w.name = t.name COLLATE NOCASE)) AS lastDay`;

export function getTemplates(db: Db): Template[] {
  return db.getAllSync<Template>(
    `SELECT ${columns} FROM template t WHERE t.deleted_at IS NULL ORDER BY t.position, t.created_at, t.rowid`,
  );
}

export function getTemplate(db: Db, id: string): Template | null {
  return db.getFirstSync<Template>(`SELECT ${columns} FROM template t WHERE t.id = ? AND t.deleted_at IS NULL`, id);
}

export function createTemplate(db: Db, name: string): string {
  const id = newId(db);
  db.runSync(
    'INSERT INTO template (id, name, position) VALUES (?, ?, (SELECT coalesce(max(position), 0) + 1 FROM template))',
    id,
    name,
  );
  return id;
}

export function renameTemplate(db: Db, id: string, name: string) {
  db.runSync('UPDATE template SET name = ? WHERE id = ?', name, id);
}

export function removeTemplate(db: Db, id: string) {
  db.runSync('UPDATE template SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Saves what you did in a workout as a new template. */
export function templateFromWorkout(db: Db, workoutId: string, name: string): string {
  const id = createTemplate(db, name);
  copyExercises(db, 'workout', workoutId, 'template', id);
  return id;
}

/** What you ticked in a workout, with each set beside the one the template had planned for it, if any. */
function compare(db: Db, id: string, workoutId: string) {
  const plan = getExercises(db, 'template', id);
  return getExercises(db, 'workout', workoutId)
    .map((exercise) => ({ ...exercise, sets: exercise.sets.filter((set) => set.done) }))
    .filter((exercise) => exercise.sets.length > 0)
    .map((exercise) => {
      const at = plan.findIndex(({ exerciseId }) => exerciseId === exercise.exerciseId);
      const [planned] = at < 0 ? [] : plan.splice(at, 1);
      const partners = lineUp(exercise.sets, planned?.sets ?? []);
      return { exercise, planned, sets: exercise.sets.map((set, i) => ({ set, planned: partners[i] })) };
    });
}

/** Whether you did anything the template doesn't have: other weights, reps or rests, or more of something. */
export function goesBeyondTemplate(db: Db, id: string, workoutId: string): boolean {
  const text = (tracking: Tracking, set: LoggedSet) => set.type + showSet(tracking, set, set.weightUnit ?? 'kg');
  return compare(db, id, workoutId).some(
    ({ exercise: { tracking, rest }, planned: before, sets }) =>
      (rest !== null && rest !== before?.rest) ||
      sets.some(({ set, planned }) => !planned || text(tracking, planned) !== text(tracking, set)),
  );
}

/**
 * Puts today's weights, reps and rests in the template, and adds any exercise or set it didn't have.
 * What you skipped stays, so one short workout never empties a template.
 */
export function updateTemplate(db: Db, id: string, workoutId: string) {
  for (const { exercise, planned, sets } of compare(db, id, workoutId)) {
    const row = planned?.id ?? addExercise(db, 'template', id, exercise.exerciseId, []);
    if (exercise.rest !== null) setRest(db, 'template', row, exercise.rest);
    for (const { set, planned: before } of sets) {
      const setId = before?.id ?? addSet(db, 'template', row);
      saveNumbers(db, 'template', setId, set);
      changeSetType(db, 'template', setId, set.type);
    }
  }
}

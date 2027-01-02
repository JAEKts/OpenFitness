import type { Day } from '../lib/dates.ts';
import { showSet } from '../lib/set-summary.ts';
import { blocksOf } from '../lib/supersets.ts';
import type { Tracking } from '../lib/tracking.ts';
import { unitsFor } from '../lib/units.ts';
import {
  addExercise,
  addSet,
  arrange,
  changeSetType,
  copyExercises,
  getExercises,
  lineUp,
  type LoggedSet,
  saveNumbers,
  setRange,
  setRest,
} from './sets.ts';
import { newId, now, type Db } from './types.ts';

export type Template = {
  id: string;
  name: string;
  /** The moment it was made, in UTC. */
  madeAt: string;
  /** The last day you did a workout from this template, or one with the same name. */
  lastDay: Day | null;
  folderId: string | null;
};

const columns = `t.id, t.name, t.created_at AS madeAt,
  (SELECT f.id FROM folder f WHERE f.id = t.folder_id AND f.deleted_at IS NULL) AS folderId,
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

export function createTemplate(db: Db, name: string, folderId: string | null = null): string {
  const id = newId(db);
  db.runSync(
    `INSERT INTO template (id, name, folder_id, position)
     VALUES (?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM template))`,
    id,
    name,
    folderId,
  );
  return id;
}

export function renameTemplate(db: Db, id: string, name: string) {
  // Workouts from another app, or from a template that's gone, are only known by its name. So they get tied to it first.
  db.runSync(
    `UPDATE workout SET template_id = ?
     WHERE name = (SELECT name FROM template WHERE id = ?) COLLATE NOCASE
       AND (template_id IS NULL OR template_id IN (SELECT id FROM template WHERE deleted_at IS NOT NULL))`,
    id,
    id,
  );
  db.runSync('UPDATE template SET name = ? WHERE id = ?', name, id);
}

export function removeTemplate(db: Db, id: string) {
  db.runSync('UPDATE template SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Saves what you did in a workout as a new template. That was the first time you did it, whatever it was called. */
export function templateFromWorkout(db: Db, workoutId: string, name: string): string {
  const id = createTemplate(db, name);
  copyExercises(db, 'workout', workoutId, 'template', id);
  db.runSync('UPDATE workout SET template_id = ? WHERE id = ? AND template_id IS NULL', id, workoutId);
  return id;
}

/** The templates in the same folder, or all of those that aren't in one. */
export function besideTemplate(db: Db, id: string): Template[] {
  const all = getTemplates(db);
  const { folderId } = all.find((template) => template.id === id) ?? { folderId: null };
  return all.filter((template) => template.folderId === folderId);
}

/** Puts a template at another place in its folder. */
export function moveTemplate(db: Db, id: string, direction: 'up' | 'down') {
  const near = besideTemplate(db, id).map((template) => template.id);
  const other = near[near.indexOf(id) + (direction === 'up' ? -1 : 1)];
  if (other === undefined) return;
  const ids = getTemplates(db).map((template) => template.id);
  const [at, to] = [ids.indexOf(id), ids.indexOf(other)];
  [ids[at], ids[to]] = [ids[to]!, ids[at]!];
  ids.forEach((each, position) => db.runSync('UPDATE template SET position = ? WHERE id = ?', position + 1, each));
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

/** The supersets you did, each as the template's rows for its exercises. */
const supersetsDone = (compared: { exercise: { group: number | null }; planned?: { id: string } }[]) =>
  blocksOf(compared.map(({ exercise, planned }) => ({ group: exercise.group, row: planned?.id })))
    .filter((block) => block.length > 1)
    .map((block) => block.map(({ row }) => row));

/** Whether you did anything the template doesn't have: other weights, reps, rests or supersets, or more of something. */
export function goesBeyondTemplate(db: Db, id: string, workoutId: string): boolean {
  const text = (tracking: Tracking, set: LoggedSet) =>
    set.type + showSet(tracking, set, unitsFor(set.weightUnit ?? 'kg'));
  const compared = compare(db, id, workoutId);
  const planned = blocksOf(getExercises(db, 'template', id)).map((block) => block.map((exercise) => exercise.id));
  return (
    compared.some(
      ({ exercise: { tracking, rest, range }, planned: before, sets }) =>
        (rest !== null && rest !== before?.rest) ||
        (range !== null && range.join() !== before?.range?.join()) ||
        sets.some(({ set, planned }) => !planned || text(tracking, planned) !== text(tracking, set)),
    ) ||
    supersetsDone(compared).some(
      (superset) => !planned.some((block) => superset.every((row) => row !== undefined && block.includes(row))),
    )
  );
}

/**
 * Puts today's weights, reps, rests and supersets in the template, and adds any exercise or set it didn't
 * have. What you skipped stays, so one short workout never empties a template.
 */
export function updateTemplate(db: Db, id: string, workoutId: string) {
  const compared = compare(db, id, workoutId);
  const rows: { exercise: { group: number | null }; planned: { id: string } }[] = [];
  for (const { exercise, planned, sets } of compared) {
    const row = planned?.id ?? addExercise(db, 'template', id, exercise.exerciseId, []);
    rows.push({ exercise, planned: { id: row } });
    if (exercise.rest !== null) setRest(db, 'template', row, exercise.rest);
    if (exercise.range !== null) setRange(db, 'template', row, exercise.range);
    for (const { set, planned: before } of sets) {
      const setId = before?.id ?? addSet(db, 'template', row);
      saveNumbers(db, 'template', setId, set);
      changeSetType(db, 'template', setId, set.type);
    }
  }
  for (const superset of supersetsDone(rows)) {
    const together = superset.flatMap((row) => row ?? []);
    // The others join wherever the first one is.
    arrange(db, 'template', id, (blocks) =>
      blocks.map((block) => [
        ...block.filter((row) => !together.includes(row) || row === together[0]),
        ...(block.includes(together[0]!) ? together.slice(1) : []),
      ]),
    );
  }
}

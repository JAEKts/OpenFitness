import { blocksOf } from '../lib/supersets.ts';
import type { SetField, SetNumbers, SetType, Tracking } from '../lib/tracking.ts';
import type { WeightUnit } from '../lib/units.ts';
import { newId, now, type Db } from './types.ts';

/**
 * A workout and a template hold the same thing: exercises in order, each with its sets. In a workout
 * they're what you did, in a template what you plan to do. These functions work on either.
 */
const tables = {
  workout: { exercise: 'workout_exercise', set: 'workout_set', owner: 'workout_id', row: 'workout_exercise_id' },
  template: { exercise: 'template_exercise', set: 'template_set', owner: 'template_id', row: 'template_exercise_id' },
} as const;
export type Holder = keyof typeof tables;

export type LoggedSet = SetNumbers & {
  id: string;
  type: SetType;
  weightUnit: WeightUnit | null;
  /** Ticked off. Always false in a template. */
  done: boolean;
};
export type LoggedExercise = {
  id: string;
  exerciseId: string;
  name: string;
  tracking: Tracking;
  /** Seconds of rest after each set. Null means your usual, and 0 means none. */
  rest: number | null;
  /** Exercises next to each other with the same number are a superset. */
  group: number | null;
  notes: string | null;
  sets: LoggedSet[];
};

export function getExercises(db: Db, holder: Holder, ownerId: string): LoggedExercise[] {
  const { exercise, set, owner, row } = tables[holder];
  const done = holder === 'workout' ? 's.completed_at IS NOT NULL' : '0';
  const exercises = db.getAllSync<Omit<LoggedExercise, 'sets'>>(
    `SELECT x.id, x.exercise_id AS exerciseId, e.name, e.tracking, x.rest_seconds AS rest,
            x.superset_group AS "group", x.notes
     FROM ${exercise} x JOIN exercise e ON e.id = x.exercise_id
     WHERE x.${owner} = ? AND x.deleted_at IS NULL ORDER BY x.position`,
    ownerId,
  );
  const sets = db.getAllSync<Omit<LoggedSet, 'done'> & { exerciseRow: string; done: number }>(
    `SELECT s.id, s.${row} AS exerciseRow, s.set_type AS type, s.weight, s.weight_unit AS weightUnit, s.reps,
            s.distance_m, s.duration_s, ${done} AS done
     FROM ${set} s JOIN ${exercise} x ON x.id = s.${row}
     WHERE x.${owner} = ? AND s.deleted_at IS NULL AND x.deleted_at IS NULL ORDER BY s.position`,
    ownerId,
  );
  return exercises.map((item) => ({
    ...item,
    sets: sets
      .filter((s) => s.exerciseRow === item.id)
      .map(({ exerciseRow: _, done: ticked, ...s }) => ({ ...s, done: ticked === 1 })),
  }));
}

/** Finds each set's partner in another list: warm-ups with warm-ups, and the other sets in order. */
export function lineUp<T extends { type: SetType }>(sets: { type: SetType }[], others: T[]): (T | undefined)[] {
  const warmUps = others.filter((set) => set.type === 'warmup');
  const working = others.filter((set) => set.type !== 'warmup');
  return sets.map((set) => (set.type === 'warmup' ? warmUps : working).shift());
}

/** Adds an exercise to the end, with `sets` empty sets ready to fill in and the same rest as last time. */
export function addExercise(
  db: Db,
  holder: Holder,
  ownerId: string,
  exerciseId: string,
  sets: SetType[] = ['normal'],
): string {
  const { exercise, set, owner, row } = tables[holder];
  const id = newId(db);
  db.runSync(
    `INSERT INTO ${exercise} (id, ${owner}, exercise_id, position, rest_seconds)
     VALUES (?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM ${exercise} WHERE ${owner} = ?),
             (SELECT we.rest_seconds FROM workout_exercise we JOIN workout w ON w.id = we.workout_id
              WHERE we.exercise_id = ? AND we.rest_seconds IS NOT NULL AND we.deleted_at IS NULL AND w.deleted_at IS NULL
              ORDER BY w.started_at DESC LIMIT 1))`,
    id,
    ownerId,
    exerciseId,
    ownerId,
    exerciseId,
  );
  sets.forEach((type, i) =>
    db.runSync(`INSERT INTO ${set} (id, ${row}, position, set_type) VALUES (?, ?, ?, ?)`, newId(db), id, i + 1, type),
  );
  return id;
}

/** A new set starts with the numbers from the set before it, since most sets repeat. */
export function addSet(db: Db, holder: Holder, exerciseRow: string): string {
  const { set, row } = tables[holder];
  const id = newId(db);
  const last = db.getFirstSync<SetNumbers & { position: number; weight_unit: WeightUnit | null }>(
    `SELECT position, weight, weight_unit, reps, distance_m, duration_s FROM ${set}
     WHERE ${row} = ? AND deleted_at IS NULL ORDER BY position DESC LIMIT 1`,
    exerciseRow,
  );
  db.runSync(
    `INSERT INTO ${set} (id, ${row}, position, weight, weight_unit, reps, distance_m, duration_s)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    exerciseRow,
    (last?.position ?? 0) + 1,
    last?.weight ?? null,
    last?.weight_unit ?? null,
    last?.reps ?? null,
    last?.distance_m ?? null,
    last?.duration_s ?? null,
  );
  return id;
}

export function saveSetValue(
  db: Db,
  holder: Holder,
  setId: string,
  field: SetField,
  value: number | null,
  unit: WeightUnit,
) {
  const { set } = tables[holder];
  if (field === 'weight') {
    const weightUnit = value === null ? null : unit;
    db.runSync(`UPDATE ${set} SET weight = ?, weight_unit = ? WHERE id = ?`, value, weightUnit, setId);
  } else {
    db.runSync(`UPDATE ${set} SET ${field} = ? WHERE id = ?`, value, setId);
  }
}

export function changeSetType(db: Db, holder: Holder, setId: string, type: SetType) {
  db.runSync(`UPDATE ${tables[holder].set} SET set_type = ? WHERE id = ?`, type, setId);
}

export function removeSet(db: Db, holder: Holder, setId: string) {
  db.runSync(`UPDATE ${tables[holder].set} SET deleted_at = ? WHERE id = ?`, now(), setId);
}

/** Takes that back. */
export function restoreSet(db: Db, holder: Holder, setId: string) {
  db.runSync(`UPDATE ${tables[holder].set} SET deleted_at = NULL WHERE id = ?`, setId);
}

type Place = { id: string; position: number; group: number | null };

const placesIn = (db: Db, holder: Holder, ownerId: string): Place[] =>
  db.getAllSync<Place>(
    `SELECT id, position, superset_group AS "group" FROM ${tables[holder].exercise}
     WHERE ${tables[holder].owner} = ? AND deleted_at IS NULL ORDER BY position`,
    ownerId,
  );

/** Returns how everything was arranged before, for taking it back. */
export function removeExercise(db: Db, holder: Holder, exerciseRow: string): Place[] {
  const { exercise } = tables[holder];
  const ownerId = ownerOf(db, holder, exerciseRow);
  const before = placesIn(db, holder, ownerId);
  db.runSync(`UPDATE ${exercise} SET deleted_at = ? WHERE id = ?`, now(), exerciseRow);
  arrange(db, holder, ownerId, (blocks) => blocks);
  return before;
}

/** Puts an exercise back where it was, in its superset if it had one. */
export function restoreExercise(db: Db, holder: Holder, exerciseRow: string, before: Place[]) {
  const { exercise } = tables[holder];
  db.runSync(`UPDATE ${exercise} SET deleted_at = NULL WHERE id = ?`, exerciseRow);
  for (const { id, position, group } of before) {
    db.runSync(`UPDATE ${exercise} SET position = ?, superset_group = ? WHERE id = ?`, position, group, id);
  }
  arrange(db, holder, ownerOf(db, holder, exerciseRow), (blocks) => blocks); // something can have changed since
}

export function setRest(db: Db, holder: Holder, exerciseRow: string, seconds: number) {
  db.runSync(`UPDATE ${tables[holder].exercise} SET rest_seconds = ? WHERE id = ?`, seconds, exerciseRow);
}

const ownerOf = (db: Db, holder: Holder, exerciseRow: string): string =>
  db.getFirstSync<{ owner: string }>(
    `SELECT ${tables[holder].owner} AS owner FROM ${tables[holder].exercise} WHERE id = ?`,
    exerciseRow,
  )!.owner;

/** Puts the exercises in another order or in other supersets. `change` gets their ids in blocks. */
export function arrange(db: Db, holder: Holder, ownerId: string, change: (blocks: string[][]) => string[][]) {
  const { exercise } = tables[holder];
  const rows = placesIn(db, holder, ownerId);
  const before = new Map(rows.map((row) => [row.id, row]));
  let position = 0;
  change(blocksOf(rows).map((block) => block.map(({ id }) => id)))
    .filter((block) => block.length > 0)
    .forEach((block, i) =>
      block.forEach((id) => {
        position++;
        const group = block.length > 1 ? i + 1 : null; // one exercise isn't a superset
        const row = before.get(id)!;
        if (row.position === position && row.group === group) return;
        db.runSync(`UPDATE ${exercise} SET position = ?, superset_group = ? WHERE id = ?`, position, group, id);
      }),
    );
}

/**
 * Moves an exercise up or down. Within a superset it trades places with the one next to it, and from
 * the edge of one, the whole superset moves. A superset next to it is passed in one go.
 */
export function moveExercise(db: Db, holder: Holder, exerciseRow: string, direction: 'up' | 'down') {
  const step = direction === 'up' ? -1 : 1;
  const swap = <T>(list: T[], at: number): T[] => {
    const to = at + step;
    if (to < 0 || to >= list.length) return list;
    return list.map((item, i) => (i === at ? list[to]! : i === to ? list[at]! : item));
  };
  arrange(db, holder, ownerOf(db, holder, exerciseRow), (blocks) => {
    const at = blocks.findIndex((block) => block.includes(exerciseRow));
    const inside = blocks[at]!.indexOf(exerciseRow);
    const isAtEdge = inside + step < 0 || inside + step >= blocks[at]!.length;
    return isAtEdge ? swap(blocks, at) : blocks.map((block, i) => (i === at ? swap(block, inside) : block));
  });
}

/** Makes a superset of an exercise and the one below it. Supersets on either side become one. */
export function joinNext(db: Db, holder: Holder, exerciseRow: string) {
  arrange(db, holder, ownerOf(db, holder, exerciseRow), (blocks) => {
    const at = blocks.findIndex((block) => block.includes(exerciseRow));
    const next = blocks[at + 1];
    return next ? [...blocks.slice(0, at), [...blocks[at]!, ...next], ...blocks.slice(at + 2)] : blocks;
  });
}

/** Takes an exercise out of its superset. It ends up right below it. */
export function leaveSuperset(db: Db, holder: Holder, exerciseRow: string) {
  arrange(db, holder, ownerOf(db, holder, exerciseRow), (blocks) =>
    blocks.flatMap((block) =>
      block.includes(exerciseRow) ? [block.filter((id) => id !== exerciseRow), [exerciseRow]] : [block],
    ),
  );
}

export type Numbers = SetNumbers & { weightUnit: WeightUnit | null };

export function saveNumbers(db: Db, holder: Holder, setId: string, numbers: Numbers) {
  db.runSync(
    `UPDATE ${tables[holder].set} SET weight = ?, weight_unit = ?, reps = ?, distance_m = ?, duration_s = ? WHERE id = ?`,
    numbers.weight,
    numbers.weight === null ? null : numbers.weightUnit,
    numbers.reps,
    numbers.distance_m,
    numbers.duration_s,
    setId,
  );
}

/** Ticks a set off. If its boxes were left empty, `numbers` (last time's) are filled in first. */
export function tickSet(db: Db, setId: string, done: boolean, numbers?: Numbers) {
  if (done && numbers) saveNumbers(db, 'workout', setId, numbers);
  db.runSync('UPDATE workout_set SET completed_at = ? WHERE id = ?', done ? now() : null, setId);
}

/**
 * Copies every exercise and set from one workout or template to another. From a workout, only what
 * was ticked. Into a workout, nothing arrives ticked.
 */
export function copyExercises(db: Db, from: Holder, fromId: string, to: Holder, toId: string) {
  const a = tables[from];
  const b = tables[to];
  const onlyDone = from === 'workout' ? 'AND s.completed_at IS NOT NULL' : '';
  for (const { id, exerciseId, position, group, rest } of db.getAllSync<{
    id: string;
    exerciseId: string;
    position: number;
    group: number | null;
    rest: number | null;
  }>(
    `SELECT x.id, x.exercise_id AS exerciseId, x.position, x.superset_group AS "group", x.rest_seconds AS rest
     FROM ${a.exercise} x WHERE x.${a.owner} = ? AND x.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM ${a.set} s WHERE s.${a.row} = x.id AND s.deleted_at IS NULL ${onlyDone})
     ORDER BY x.position`,
    fromId,
  )) {
    const copy = newId(db);
    db.runSync(
      `INSERT INTO ${b.exercise} (id, ${b.owner}, exercise_id, position, superset_group, rest_seconds)
       VALUES (?, ?, ?, ?, ?, ?)`,
      copy,
      toId,
      exerciseId,
      position,
      group,
      rest,
    );
    db.runSync(
      `INSERT INTO ${b.set} (id, ${b.row}, position, set_type, weight, weight_unit, reps, distance_m, duration_s)
       SELECT ? || ':' || row_number() OVER (ORDER BY s.position), ?, row_number() OVER (ORDER BY s.position),
              s.set_type, s.weight, s.weight_unit, s.reps, s.distance_m, s.duration_s
       FROM ${a.set} s WHERE s.${a.row} = ? AND s.deleted_at IS NULL ${onlyDone}`,
      copy, // a new id, numbered for each set
      copy,
      id,
    );
  }
  arrange(db, to, toId, (blocks) => blocks); // what was skipped can leave a superset of one
}

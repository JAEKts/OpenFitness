import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import {
  addExercise,
  getExercises,
  joinNext,
  leaveSuperset,
  moveExercise,
  removeExercise,
  removeSet,
  restoreExercise,
  restoreSet,
  tickSet,
} from '../src/db/sets.ts';
import {
  createTemplate,
  getTemplates,
  goesBeyondTemplate,
  moveTemplate,
  templateFromWorkout,
  updateTemplate,
} from '../src/db/templates.ts';
import { finishWorkout, startWorkout } from '../src/db/workouts.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
after(() => phones.forEach((p) => p.cleanUp()));

/** A template with five exercises called a to e, and a way to see its order and supersets, such as "a (b c) d e". */
function plan() {
  const made = freshPhone();
  phones.push(made);
  const { db } = made;
  const ids = db.getAllSync<{ id: string }>('SELECT id FROM exercise ORDER BY id LIMIT 5').map(({ id }) => id);
  const letter = (id: string) => 'abcde'[ids.indexOf(id)]!;
  const template = createTemplate(db, 'Plan');
  const rows = Object.fromEntries(ids.map((id) => [letter(id), addExercise(db, 'template', template, id)]));
  const show = (holder: 'template' | 'workout' = 'template', owner = template) => {
    let text = '';
    let open: number | null = null;
    for (const { exerciseId, group } of getExercises(db, holder, owner)) {
      if (open !== null && group !== open) text += ')';
      text += ` ${group !== null && group !== open ? '(' : ''}${letter(exerciseId)}`;
      open = group;
    }
    return `${text}${open === null ? '' : ')'}`.trim();
  };
  return { db, ids, template, rows, show };
}

test('exercises join and leave a superset', () => {
  const { db, rows, show } = plan();
  assert.equal(show(), 'a b c d e');
  joinNext(db, 'template', rows.b!);
  assert.equal(show(), 'a (b c) d e');
  joinNext(db, 'template', rows.d!);
  assert.equal(show(), 'a (b c) (d e)', 'next to each other, but apart');
  joinNext(db, 'template', rows.c!);
  assert.equal(show(), 'a (b c d e)');
  leaveSuperset(db, 'template', rows.c!);
  assert.equal(show(), 'a (b d e) c');
  joinNext(db, 'template', rows.c!);
  assert.equal(show(), 'a (b d e) c', 'nothing below it to join');
  removeExercise(db, 'template', rows.d!);
  assert.equal(show(), 'a (b e) c');
  removeExercise(db, 'template', rows.e!);
  assert.equal(show(), 'a b c', 'one exercise isn’t a superset');
});

test('a removed exercise goes back where it was', () => {
  const { db, template, ids, rows, show } = plan();
  joinNext(db, 'template', rows.b!);
  assert.equal(show(), 'a (b c) d e');
  const before = removeExercise(db, 'template', rows.c!);
  assert.equal(show(), 'a b d e', 'one exercise isn’t a superset');
  restoreExercise(db, 'template', rows.c!, before);
  assert.equal(show(), 'a (b c) d e');

  // With something added in the meantime, that stays too.
  const again = removeExercise(db, 'template', rows.a!);
  addExercise(db, 'template', template, ids[0]!);
  assert.equal(show(), '(b c) d e a');
  restoreExercise(db, 'template', rows.a!, again);
  assert.equal(show(), 'a (b c) d e a');

  const [first] = getExercises(db, 'template', template);
  removeSet(db, 'template', first!.sets[0]!.id);
  assert.equal(getExercises(db, 'template', template)[0]!.sets.length, 0);
  restoreSet(db, 'template', first!.sets[0]!.id);
  assert.deepEqual(getExercises(db, 'template', template)[0], first);
});

test('a superset moves as one, and its exercises can trade places', () => {
  const { db, rows, show } = plan();
  joinNext(db, 'template', rows.b!);
  moveExercise(db, 'template', rows.a!, 'down');
  assert.equal(show(), '(b c) a d e', 'past the whole superset');
  moveExercise(db, 'template', rows.c!, 'down');
  assert.equal(show(), 'a (b c) d e');
  moveExercise(db, 'template', rows.c!, 'up');
  assert.equal(show(), 'a (c b) d e');
  moveExercise(db, 'template', rows.c!, 'up');
  assert.equal(show(), '(c b) a d e');
  moveExercise(db, 'template', rows.c!, 'up');
  assert.equal(show(), '(c b) a d e', 'already at the top');
});

test('a superset goes from template to workout and back', () => {
  const { db, template, rows, show } = plan();
  joinNext(db, 'template', rows.a!);
  const workout = startWorkout(db, '2026-12-01', 'Plan', { holder: 'template', id: template });
  assert.equal(show('workout', workout), '(a b) c d e');
  const done = getExercises(db, 'workout', workout);
  done.forEach(({ sets }) =>
    sets.forEach((set) =>
      tickSet(db, set.id, true, { weight: 50, weightUnit: 'kg', reps: 5, distance_m: null, duration_s: null }),
    ),
  );
  updateTemplate(db, template, workout);
  assert.equal(goesBeyondTemplate(db, template, workout), false);

  joinNext(db, 'workout', done[3]!.id);
  joinNext(db, 'workout', done[1]!.id);
  assert.equal(show('workout', workout), '(a b c) (d e)');
  assert.equal(goesBeyondTemplate(db, template, workout), true, 'a new superset is worth asking about');
  updateTemplate(db, template, workout);
  assert.equal(show(), '(a b c) (d e)');
  assert.equal(goesBeyondTemplate(db, template, workout), false);

  // Skip one of the pair, and the template made from the workout has no superset of one.
  tickSet(db, done[4]!.sets[0]!.id, false);
  finishWorkout(db, workout);
  assert.equal(show('template', templateFromWorkout(db, workout, 'Short')), '(a b c) d');
});

test('exercises that end up together join wherever the first one is', () => {
  const { db, template, rows, show } = plan();
  joinNext(db, 'template', rows.b!);
  const workout = startWorkout(db, '2026-12-01', 'Plan');
  const [a, , , d] = getExercises(db, 'template', template).map(({ exerciseId }) => exerciseId);
  const [first, second] = [a!, d!].map((id) => addExercise(db, 'workout', workout, id));
  joinNext(db, 'workout', first!);
  getExercises(db, 'workout', workout).forEach(({ sets }) => sets.forEach((set) => tickSet(db, set.id, true)));
  assert.ok(second);
  updateTemplate(db, template, workout);
  assert.equal(show(), '(a d) (b c) e');
});

test('templates can be put in any order', () => {
  const { db, template } = plan();
  const [push, pull] = [createTemplate(db, 'Push'), createTemplate(db, 'Pull')];
  const names = () => getTemplates(db).map(({ name }) => name);
  assert.deepEqual(names(), ['Plan', 'Push', 'Pull']);
  moveTemplate(db, pull, 'up');
  moveTemplate(db, pull, 'up');
  moveTemplate(db, pull, 'up');
  assert.deepEqual(names(), ['Pull', 'Plan', 'Push']);
  moveTemplate(db, template, 'down');
  moveTemplate(db, push, 'up');
  assert.deepEqual(names(), ['Push', 'Pull', 'Plan']);
  createTemplate(db, 'Legs');
  assert.deepEqual(names(), ['Push', 'Pull', 'Plan', 'Legs']);
});

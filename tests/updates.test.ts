import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getWeighIn } from '../src/db/body.ts';
import { addTotals, getEntries } from '../src/db/diary.ts';
import { migrations } from '../src/db/schema.ts';
import { getExercises } from '../src/db/sets.ts';
import { setUp } from '../src/db/setup.ts';
import type { Db } from '../src/db/types.ts';
import { workoutsOn } from '../src/db/workouts.ts';
import { emptyDatabase, freshPhone } from './helpers.ts';

const phone = freshPhone();
after(phone.cleanUp);
const day = '2026-03-02';

/** A phone with some of everything on it, as an earlier version of the app left it. */
function phoneFrom(version: number): Db {
  const db = emptyDatabase();
  migrations.slice(0, version).forEach((step) => db.execSync(step));
  db.execSync(`
    PRAGMA user_version = ${version};
    INSERT INTO profile (id, weight_unit) VALUES (1, 'lb');
    INSERT INTO meal (id, name, position) VALUES ('lunch', 'Second Breakfast', 1);
    INSERT INTO body_entry (id, log_date, kind, value, unit, measured_at)
      VALUES ('b1', '${day}', 'weight', 200.5, 'lb', '${day}T12:00:00.000Z');
    INSERT INTO food (id, kind, name, source) VALUES ('f1', 'custom', 'Shake', 'user');
    INSERT INTO food_portion (id, food_id, name, amount) VALUES ('p1', 'f1', '1 bottle', 330);
    INSERT INTO food_nutrient (food_id, nutrient_id, per_100) VALUES ('f1', 208, 60), ('f1', 203, 8);
    INSERT INTO diary_entry (id, log_date, meal_id, food_id, portion_id, quantity, amount, logged_at)
      VALUES ('e1', '${day}', 'lunch', 'f1', 'p1', 2, 660, '${day}T18:00:00.000Z');
    INSERT INTO exercise (id, name, tracking) VALUES ('own', 'Sandbag Carry', 'weight_reps');
    INSERT INTO exercise_muscle (exercise_id, muscle, role) VALUES ('own', 'glutes', 'primary');
    INSERT INTO template (id, name) VALUES ('t1', 'Outside');
    INSERT INTO template_exercise (id, template_id, exercise_id, position) VALUES ('tx1', 't1', 'own', 0);
    INSERT INTO template_set (id, template_exercise_id, position, weight, weight_unit, reps)
      VALUES ('ts1', 'tx1', 0, 100, 'lb', 5);
    INSERT INTO workout (id, template_id, name, log_date, started_at, finished_at)
      VALUES ('w1', 't1', 'Outside', '${day}', '${day}T17:00:00.000Z', '${day}T18:00:00.000Z');
    INSERT INTO workout_exercise (id, workout_id, exercise_id, position) VALUES ('wx1', 'w1', 'own', 0);
    INSERT INTO workout_set (id, workout_exercise_id, position, weight, weight_unit, reps, completed_at)
      VALUES ('s1', 'wx1', 0, 120, 'lb', 6, '${day}T17:30:00.000Z');`);
  return db;
}

// Someone can skip as many updates as they like, or restore a copy from years ago.
for (let version = 1; version < migrations.length; version++) {
  test(`everything's still there after an update from data version ${version}`, () => {
    const db = phoneFrom(version);
    setUp(db, phone.ref, 'kg');

    const weighIn = getWeighIn(db, day)!;
    assert.deepEqual([weighIn.value, weighIn.unit], [200.5, 'lb']);
    const entries = getEntries(db, day);
    assert.deepEqual(entries.map(({ name, portion, quantity }) => [name, portion, quantity]), [['Shake', '1 bottle', 2]]); // prettier-ignore
    const { kcal, protein } = addTotals(entries);
    assert.deepEqual([Math.round(kcal.amount), Math.round(protein.amount)], [396, 53]);
    assert.equal(workoutsOn(db, day)[0]!.name, 'Outside');
    const [exercise] = getExercises(db, 'workout', 'w1');
    assert.equal(exercise!.name, 'Sandbag Carry');
    assert.deepEqual([exercise!.sets[0]!.weight, exercise!.sets[0]!.reps, exercise!.sets[0]!.done], [120, 6, true]);
    assert.equal(getExercises(db, 'template', 't1')[0]!.sets[0]!.reps, 5);

    const now = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
    assert.equal(now.user_version, migrations.length);
    assert.deepEqual(db.getAllSync('PRAGMA foreign_key_check'), []);
    assert.equal(db.getFirstSync<{ quick_check: string }>('PRAGMA quick_check')!.quick_check, 'ok');
  });
}

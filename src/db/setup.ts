import type { WeightUnit } from '../lib/units.ts';
import { migrations } from './schema.ts';
import type { Db } from './types.ts';

const meals = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snacks', 'Snacks'],
] as const;

/** Brings the user's database up to date, and fills in what a first run needs. */
export function setUp(db: Db, ref: Db, defaultUnit: WeightUnit) {
  db.execSync('PRAGMA foreign_keys = ON');

  const { user_version: done } = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
  if (done > migrations.length) {
    throw new Error('This data was saved by a newer version of the app. Update the app to open it.');
  }
  for (let version = done; version < migrations.length; version++) {
    db.withTransactionSync(() => {
      db.execSync(migrations[version]!);
      db.execSync(`PRAGMA user_version = ${version + 1}`);
    });
  }

  db.withTransactionSync(() => {
    db.runSync('INSERT OR IGNORE INTO profile (id, weight_unit) VALUES (1, ?)', defaultUnit);
    meals.forEach(([id, name], position) =>
      db.runSync('INSERT OR IGNORE INTO meal (id, name, position) VALUES (?, ?, ?)', id, name, position),
    );
    copyExercises(db, ref);
  });
}

/** Adds built-in exercises the user's database doesn't have yet. */
function copyExercises(db: Db, ref: Db) {
  const count = (from: Db, where: string) =>
    from.getFirstSync<{ n: number }>(`SELECT count(*) AS n FROM exercise ${where}`)!.n;
  if (count(db, "WHERE source = 'free_exercise_db'") === count(ref, '')) return;

  const exercises = ref.getAllSync('SELECT id, name, tracking, equipment, instructions FROM exercise');
  db.runSync(
    `INSERT OR IGNORE INTO exercise (id, name, tracking, equipment, instructions, source)
     SELECT value ->> 'id', value ->> 'name', value ->> 'tracking', value ->> 'equipment',
            value ->> 'instructions', 'free_exercise_db'
     FROM json_each(?)`,
    JSON.stringify(exercises),
  );
  const muscles = ref.getAllSync('SELECT exercise_id, muscle, role FROM exercise_muscle');
  db.runSync(
    `INSERT OR IGNORE INTO exercise_muscle (exercise_id, muscle, role)
     SELECT value ->> 'exercise_id', value ->> 'muscle', value ->> 'role' FROM json_each(?)`,
    JSON.stringify(muscles),
  );
}

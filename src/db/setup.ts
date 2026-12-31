import type { WeightUnit } from '../lib/units.ts';
import { renameFoods } from './foods.ts';
import { usualMeals } from './meals.ts';
import { migrations } from './schema.ts';
import type { Db } from './types.ts';

/** Makes a new database one that can take the place of another. Without this, it has no pages to copy. */
export const startEmpty = (db: Db) => db.execSync('CREATE TABLE page (a); DROP TABLE page;');

/** Brings the user's database up to date, and fills in what a first run needs. */
export function setUp(db: Db, ref: Db, defaultUnit: WeightUnit) {
  // Off while the tables change: with it on, making a table again would empty the ones that point to it.
  db.execSync('PRAGMA foreign_keys = OFF');

  const { user_version: done } = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
  if (done > migrations.length) {
    throw new Error('This data was saved by a newer version of the app. Update the app to open it.');
  }
  const loose = () => db.getAllSync('PRAGMA foreign_key_check').length;
  for (let version = done; version < migrations.length; version++) {
    db.withTransactionSync(() => {
      const before = loose();
      db.execSync(migrations[version]!);
      if (loose() > before) throw new Error('This update would have lost data, so nothing was changed.');
      db.execSync(`PRAGMA user_version = ${version + 1}`);
    });
  }
  db.execSync('PRAGMA foreign_keys = ON');

  db.withTransactionSync(() => {
    db.runSync('INSERT OR IGNORE INTO profile (id, weight_unit) VALUES (1, ?)', defaultUnit);
    usualMeals.forEach(({ id, name }, position) =>
      db.runSync('INSERT OR IGNORE INTO meal (id, name, position) VALUES (?, ?, ?)', id, name, position),
    );
    copyExercises(db, ref);
    renameFoods(db, ref);
  });
}

/** Copies in the built-in exercises, and again when a new version of the app adds or renames some. */
function copyExercises(db: Db, ref: Db) {
  const names = (from: Db, where: string) =>
    from.getFirstSync<{ list: string | null }>(
      `SELECT group_concat(id || name, '|') AS list FROM (SELECT id, name FROM exercise ${where} ORDER BY id)`,
    )!.list;
  // Exercises you've made have the source "user", and are never touched here.
  if (names(db, "WHERE source <> 'user'") === names(ref, '')) return;

  const exercises = ref.getAllSync('SELECT id, name, tracking, kind, equipment, instructions FROM exercise');
  db.runSync(
    `INSERT INTO exercise (id, name, tracking, kind, equipment, instructions, source)
     SELECT value ->> 'id', value ->> 'name', value ->> 'tracking', value ->> 'kind', value ->> 'equipment',
            value ->> 'instructions', 'free_exercise_db'
     FROM json_each(?) WHERE true
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, kind = excluded.kind, equipment = excluded.equipment,
                                    instructions = excluded.instructions`,
    JSON.stringify(exercises),
  );
  const muscles = ref.getAllSync('SELECT exercise_id, muscle, role FROM exercise_muscle');
  db.runSync(
    `INSERT OR IGNORE INTO exercise_muscle (exercise_id, muscle, role)
     SELECT value ->> 'exercise_id', value ->> 'muscle', value ->> 'role' FROM json_each(?)`,
    JSON.stringify(muscles),
  );
}

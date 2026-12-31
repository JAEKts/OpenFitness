/**
 * Makes every file that Settings > Export can, from a made-up month with at least one of everything in it. For
 * looking at them, and for checking them with other programs.
 *
 *   node tests/sample-files.ts samples [password]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { addEntry } from '../src/db/diary.ts';
import { type FileKind, makeFile } from '../src/db/export-file.ts';
import { setGoal } from '../src/db/goals.ts';
import { insertFood } from '../src/db/own-foods.ts';
import { setTargets } from '../src/db/targets.ts';
import { last, month, now, on, start } from './made-up-month.ts';

const [, , folder = 'samples', password = ''] = process.argv;
const { db, ref, cleanUp } = month();

// What the tests do without: a second goal and targets, every nutrient there is, and the rest of what a set can say.
setGoal(db, on(20), 0);
setTargets(db, on(20), { kcal: 2700, protein: 170, carbs: 300, fat: 90 });
const nutrients = db.getAllSync<{ id: number; unit: string }>('SELECT id, unit FROM nutrient');
const banana = insertFood(db, {
  ...{ kind: 'custom', name: 'Banana', brand: null, barcode: null, unit: 'g', source: 'user' },
  ...{ serving: { name: '1 medium', amount: 118 }, per100: new Map(nutrients.map(({ id }) => [id, 0.21])) },
});
addEntry(db, ref, on(12), 'snacks', banana, { portionId: null, quantity: 118, amount: 118 });
db.runSync(`UPDATE workout_exercise SET rest_seconds = 90, notes = 'Feet higher than last time' WHERE position = 2`);
db.runSync(`UPDATE workout_set SET set_type = 'failure', rpe = 10 WHERE weight = 80`);

mkdirSync(folder, { recursive: true });
for (const kind of ['pdf', 'csv', 'workouts', 'json', 'phr'] satisfies FileKind[]) {
  const { name, data } = makeFile(db, { kind, from: start, to: last, name: 'Sam Sample', password }, now);
  writeFileSync(join(folder, name), data);
  console.log(name);
}
cleanUp();

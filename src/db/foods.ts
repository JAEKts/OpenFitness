import { plain, singular, stem } from '../lib/text.ts';
import type { Db } from './types.ts';

/**
 * Foods live in two places. `ref` is the read-only USDA list that ships with the app. `db` is the
 * user's own database, which gets a copy of each food the first time it's logged. That way a backup
 * is complete by itself, and an updated food list never changes what was logged before.
 */

/** Null means the source doesn't say, which isn't the same as zero. */
export type Macros = {
  kcal: number | null;
  protein: number | null;
  /** All of them. `netCarbs` in diary.ts takes the fibre off. */
  carbs: number | null;
  fibre: number | null;
  fat: number | null;
};
export type Portion = { id: string; name: string; grams: number };
export type Food = { id: string; name: string; source: string; per100: Macros; portions: Portion[] };
export type FoodResult = { id: string; name: string; detail: string | null; kcal: number | null };

const usdaId = (fdcId: number) => `fdc:${fdcId}`;
const fdcId = (id: string) => (id.startsWith('fdc:') ? Number(id.slice(4)) : null);

/** Picks the headline nutrients out of a food's rows. The numbers are USDA's own codes. */
export const macroColumns = (rows: string, scale = '1') =>
  Object.entries({ kcal: 208, protein: 203, carbs: 205, fibre: 291, fat: 204 })
    .map(([name, code]) => `max(CASE ${rows}.nutrient_id WHEN ${code} THEN ${rows}.per_100 END) * ${scale} AS ${name}`)
    .join(', ');

export function scaleMacros(per100: Macros, grams: number): Macros {
  const scale = (value: number | null) => (value === null ? null : (value * grams) / 100);
  return {
    kcal: scale(per100.kcal),
    protein: scale(per100.protein),
    carbs: scale(per100.carbs),
    fibre: scale(per100.fibre),
    fat: scale(per100.fat),
  };
}

export function foodCount(ref: Db): number {
  return ref.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM food')!.n;
}

/**
 * Every word typed has to start a word in the name. Then the clues are added up: is this the food
 * itself or something made with it, are the words side by side, and how likely is it to be what
 * anyone means (its weight, worked out in scripts/build-reference.ts). Without the balance,
 * "chicken" fills up with lab-style cuts and "salmon" with salads.
 */
export function searchFoods(ref: Db, text: string, limit = 60): FoodResult[] {
  const typed = plain(text).split(' ').filter(Boolean);
  if (typed.length === 0) return [];
  const words = typed.map(stem);
  const whole = typed.map(singular);

  const rows = ref.getAllSync<{ id: number; name: string; category: string | null; kcal: number | null }>(
    `SELECT id, name, category, kcal FROM food
     WHERE ${words.map(() => 'search LIKE ?').join(' AND ')}
     ORDER BY 20 * (? IN (head, flipped))
            + 20 * (search LIKE ?)
            + ${whole.map(() => 'max(10 * (search LIKE ?), 8 * (search LIKE ?))').join(' + ')}
            + 10 * (search LIKE ?)
            + weight DESC, name
     LIMIT ?`,
    ...words.map((word) => `% ${word}%`),
    whole.join(' '), // the food itself: "Rice, white" for "rice" or "white rice"
    `% ${words.join(' ')}%`, // the words side by side
    ...whole.flatMap((word) => [`% ${word} %`, `% ${word}s %`]), // whole words, not just beginnings
    ` ${words[0]}%`, // the name begins with the first word
    limit,
  );
  return rows.map((row) => ({ id: usdaId(row.id), name: row.name, detail: row.category, kcal: row.kcal }));
}

/** What you logged most recently, newest first. */
export function recentFoods(db: Db, limit = 30): FoodResult[] {
  return db.getAllSync<FoodResult>(
    `SELECT f.id, f.name, NULL AS detail,
            (SELECT per_100 FROM food_nutrient WHERE food_id = f.id AND nutrient_id = 208) AS kcal
     FROM diary_entry d JOIN food f ON f.id = d.food_id
     WHERE d.deleted_at IS NULL AND f.deleted_at IS NULL
     GROUP BY f.id ORDER BY max(d.created_at) DESC LIMIT ?`,
    limit,
  );
}

type FoodRow = { name: string; source: string } & Macros;

function toFood(id: string, row: FoodRow, portions: Portion[]): Food {
  const { name, source, ...per100 } = row;
  return { id, name, source, per100, portions };
}

/** The user's own copy if there is one, otherwise the built-in food. */
export function getFood(db: Db, ref: Db, id: string): Food | null {
  const query = (table: string) =>
    `SELECT f.name, f.source, ${macroColumns('n')}
     FROM food f LEFT JOIN ${table} n ON n.food_id = f.id WHERE f.id = ? GROUP BY f.id`;

  const own = db.getFirstSync<FoodRow>(query('food_nutrient'), id);
  if (own) {
    const portions = db.getAllSync<Portion>(
      'SELECT id, name, amount AS grams FROM food_portion WHERE food_id = ? ORDER BY position',
      id,
    );
    return toFood(id, own, portions);
  }

  const usda = fdcId(id);
  const builtIn = usda === null ? null : ref.getFirstSync<FoodRow>(query('food_nutrient'), usda);
  if (!builtIn) return null;
  const portions = ref
    .getAllSync<{ position: number; name: string; grams: number }>(
      'SELECT position, name, grams FROM food_portion WHERE food_id = ? ORDER BY position',
      usda,
    )
    .map(({ position, name, grams }) => ({ id: `${id}:${position}`, name, grams }));
  return toFood(id, builtIn, portions);
}

/** Copies a built-in food into the user's database, with every nutrient it has. Safe to repeat. */
export function keepFood(db: Db, ref: Db, id: string) {
  if (db.getFirstSync('SELECT 1 FROM food WHERE id = ?', id)) return;
  const usda = fdcId(id);
  const food = getFood(db, ref, id);
  if (usda === null || !food) throw new Error(`No food with the id ${id}`);

  db.runSync(
    "INSERT INTO food (id, kind, name, source, source_ref) VALUES (?, 'generic', ?, ?, ?)",
    id,
    food.name,
    food.source,
    String(usda),
  );
  food.portions.forEach((portion, position) =>
    db.runSync(
      'INSERT INTO food_portion (id, food_id, name, amount, position) VALUES (?, ?, ?, ?, ?)',
      portion.id,
      id,
      portion.name,
      portion.grams,
      position,
    ),
  );
  const values = JSON.stringify(
    ref.getAllSync(
      `SELECT n.nutrient_id, n.per_100, t.name, t.unit, t.position
       FROM food_nutrient n JOIN nutrient t ON t.id = n.nutrient_id WHERE n.food_id = ?`,
      usda,
    ),
  );
  // Some USDA foods list extras, such as amino acids, that the starting nutrient list leaves out.
  db.runSync(
    `INSERT OR IGNORE INTO nutrient (id, name, unit, category, position)
     SELECT value ->> 'nutrient_id', value ->> 'name', value ->> 'unit', 'other', value ->> 'position'
     FROM json_each(?)`,
    values,
  );
  db.runSync(
    `INSERT INTO food_nutrient (food_id, nutrient_id, per_100)
     SELECT ?, value ->> 'nutrient_id', value ->> 'per_100' FROM json_each(?)`,
    id,
    values,
  );
}

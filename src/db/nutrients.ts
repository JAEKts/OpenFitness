import { addDays, type Day, today } from '../lib/dates.ts';
import { nutrientName } from '../lib/nutrient-names.ts';
import { type Need, needsFor } from '../lib/nutrient-needs.ts';
import { loggedDays } from './logged-days.ts';
import { getAbout } from './profile.ts';
import { getDayTargets } from './training-plan.ts';
import { newId, now, type Db } from './types.ts';

export type Nutrient = { code: number; name: string; unit: 'kcal' | 'g' | 'mg' | 'ug' };
/** `atLeast` means there's more, because a food or an ingredient doesn't say how much it has. */
export type NutrientTotal = { amount: number; atLeast: boolean };

/** Calories, protein, carbs and fat. Their targets are kept in targets.ts. */
const ownPage = '203, 204, 205, 208';

/** Every nutrient that the app keeps, in the usual order. */
export const allNutrients = (db: Db): Nutrient[] =>
  db
    .getAllSync<Nutrient>('SELECT id AS code, name, unit FROM nutrient ORDER BY position, id')
    .map((one) => ({ ...one, name: nutrientName(one.code, one.name) }));

/**
 * What someone ate in a day, or a day's average over several. A nutrient that none of the foods lists isn't there:
 * it's unknown, not zero.
 */
export function nutrientsOn(db: Db, days: Day[]): Map<number, NutrientTotal> {
  const rows = db.getAllSync<{ code: number; amount: number; known: number; foods: number; partial: number }>(
    `WITH eaten AS (
       SELECT food_id, amount FROM diary_entry WHERE deleted_at IS NULL AND log_date IN (${days.map(() => '?').join(', ')})
     )
     SELECT n.nutrient_id AS code, sum(n.per_100 * e.amount / 100) AS amount, count(*) AS known,
            (SELECT count(*) FROM eaten) AS foods, max(n.is_partial) AS partial
     FROM eaten e JOIN food_nutrient n ON n.food_id = e.food_id GROUP BY n.nutrient_id`,
    ...days,
  );
  return new Map(
    rows.map(({ code, amount, known, foods, partial }) => [
      code,
      { amount: amount / days.length, atLeast: known < foods || partial === 1 },
    ]),
  );
}

/** The days up to this one that an average can go by: the ones with food, without the odd ones, and not today. */
export const daysToAverage = (db: Db, day: Day, length: number): Day[] =>
  loggedDays(db, day === today() ? day : addDays(day, 1))
    .filter((one) => one.counts && one.day > addDays(day, day === today() ? -length - 1 : -length))
    .map((one) => one.day);

export type NutrientSource = {
  id: string;
  name: string;
  brand: string | null;
  amount: number | null;
  atLeast: boolean;
};

/** Which of a day's foods had how much of a nutrient, the most first. Null for a food that doesn't say. */
export const nutrientSources = (db: Db, day: Day, code: number): NutrientSource[] =>
  db
    .getAllSync<NutrientSource & { partial: number | null }>(
      `SELECT d.id, f.name, f.brand, n.per_100 * d.amount / 100 AS amount, n.is_partial AS partial
       FROM diary_entry d JOIN food f ON f.id = d.food_id
       LEFT JOIN food_nutrient n ON n.food_id = d.food_id AND n.nutrient_id = ?
       WHERE d.log_date = ? AND d.deleted_at IS NULL ORDER BY amount IS NULL, amount DESC, d.created_at`,
      code,
      day,
    )
    .map(({ partial, ...source }) => ({ ...source, atLeast: partial === 1 }));

/**
 * What to get and what to stay under on a day: the daily targets, the usual needs, and in place of those the ones
 * that someone set.
 */
export function dayNeeds(db: Db, day: Day): Map<number, Need & { isOwn: boolean }> {
  const { sex, age } = getAbout(db, day);
  const { targets } = getDayTargets(db, day);
  const needs = new Map(
    [...needsFor(sex, age, targets?.kcal)].map(([code, need]) => [code, { ...need, isOwn: false }]),
  );
  for (const [code, amount] of [
    [208, targets?.kcal],
    [203, targets?.protein],
    [205, targets?.carbs],
    [204, targets?.fat],
  ] as const) {
    if (amount) needs.set(code, { min: amount, max: null, isOwn: true });
  }
  const own = db.getAllSync<{ code: number; min: number | null; max: number | null }>(
    `SELECT nutrient_id AS code, min_amount AS min, max_amount AS max FROM nutrient_target
     WHERE nutrient_id NOT IN (${ownPage}) AND deleted_at IS NULL AND valid_from <= ?
     ORDER BY valid_from, created_at`, // the latest one of each wins
    day,
  );
  for (const { code, min, max } of own) needs.set(code, { min: min || null, max, isOwn: true });
  return needs;
}

/**
 * Sets what to get and what to stay under from a day on. Both can be null, for no target at all. With null in
 * place of the two, it's back to the usual needs, for every day.
 */
export function setNeed(db: Db, day: Day, code: number, need: Need | null) {
  db.runSync(
    `UPDATE nutrient_target SET deleted_at = ?
     WHERE nutrient_id = ? AND deleted_at IS NULL AND (? OR valid_from >= ?)`,
    now(),
    code,
    need === null ? 1 : 0,
    day,
  );
  if (need === null) return;
  db.runSync(
    `INSERT INTO nutrient_target (id, nutrient_id, min_amount, max_amount, valid_from, source)
     VALUES (?, ?, ?, ?, ?, 'user')`,
    newId(db),
    code,
    need.min ?? (need.max === null ? 0 : null), // zero means none, as it does for the four in targets.ts
    need.max,
    day,
  );
}

/** How much of a nutrient there was on each day with food, for a chart. A day on which no food says is left out. */
export const nutrientByDay = (db: Db, code: number, from: Day, to: Day): { day: Day; amount: number }[] =>
  db.getAllSync(
    `SELECT d.log_date AS day, sum(n.per_100 * d.amount / 100) AS amount
     FROM diary_entry d JOIN food_nutrient n ON n.food_id = d.food_id AND n.nutrient_id = ?
     WHERE d.deleted_at IS NULL AND d.log_date BETWEEN ? AND ? GROUP BY d.log_date ORDER BY d.log_date`,
    code,
    from,
    to,
  );

export type RichFood = {
  id: string;
  name: string;
  way: string | null;
  portion: string;
  grams: number;
  amount: number;
  kcal: number;
};

/** Nobody eats these by the plate, or for a vitamin. */
const notMeals = [
  'Spices and Herbs',
  'Mustard and other condiments',
  'Salad dressings and vegetable oils',
  'Dips, gravies, other sauces',
  'Baked Products', // baking powder and the like
  'Sweets',
  'Sport and energy drinks',
];

/**
 * Everyday foods with the most of a nutrient for their calories, and how much a portion has: the one that's nearest
 * to 100 g, since a list starts with a slice or a single berry for some. It has to bring at least `worth` of it.
 */
export const foodsRichIn = (ref: Db, code: number, worth: number, limit = 15): RichFood[] =>
  ref
    .getAllSync<RichFood>(
      `SELECT 'fdc:' || f.id AS id, p.name, p.way, o.name AS portion, o.grams,
              n.per_100 * o.grams / 100 AS amount, f.kcal * o.grams / 100 AS kcal
       FROM plain p JOIN food f ON f.id = p.food_id
       JOIN food_nutrient n ON n.food_id = f.id AND n.nutrient_id = ?
       JOIN food_portion o ON o.food_id = f.id AND o.position = (
         SELECT position FROM food_portion WHERE food_id = f.id AND grams > 0
         ORDER BY name LIKE '%amount%', CASE WHEN grams > 100 THEN grams / 100 ELSE 100 / grams END LIMIT 1)
       WHERE p.is_first = 1 AND f.category NOT IN (${notMeals.map(() => '?').join(', ')}) AND f.category NOT LIKE 'Diet %'
         AND n.per_100 * o.grams / 100 >= ? AND f.kcal * o.grams / 100 BETWEEN 10 AND 500
       ORDER BY n.per_100 / f.kcal DESC LIMIT ?`,
      code,
      ...notMeals,
      worth,
      limit,
    )
    .map((food) => ({
      ...food,
      portion: food.portion.includes('amount') ? `${Math.round(food.grams)} g` : food.portion,
    }));

/** What 100 g of a food has, from the user's own list or else from the built-in one. */
export function foodNutrients(db: Db, ref: Db, id: string): Map<number, NutrientTotal> {
  const rows = (from: Db, key: string | number, partial: string) =>
    from.getAllSync<{ code: number; amount: number; partial: number }>(
      `SELECT nutrient_id AS code, per_100 AS amount, ${partial} AS partial FROM food_nutrient WHERE food_id = ?`,
      key,
    );
  const own = rows(db, id, 'is_partial');
  const found = own.length === 0 && id.startsWith('fdc:') ? rows(ref, Number(id.slice(4)), '0') : own;
  return new Map(found.map(({ code, amount, partial }) => [code, { amount, atLeast: partial === 1 }]));
}

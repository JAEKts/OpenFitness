import type { Day } from '../lib/dates.ts';
import type { FoodUnit } from '../lib/portions.ts';
import { addEntry } from './diary.ts';
import { type Amount, keepFood, macroColumns, type Macros, newestVersion, partialColumn, sameAmount } from './foods.ts';
import { moveEntries } from './own-foods.ts';
import { newId, type Db } from './types.ts';

/**
 * A recipe is a food made of other foods. Its nutrients are worked out again after every change, per
 * 100 g of the finished dish, so logging a plate of it works like logging anything else.
 *
 * Changes save by themselves. If earlier days have the recipe, the first change makes a new version,
 * and those days keep the old one.
 */

export type Ingredient = Macros & {
  id: string;
  foodId: string;
  name: string;
  brand: string | null;
  portionId: string | null;
  portion: string | null;
  quantity: number;
  amount: number;
  unit: FoodUnit;
};
export type Recipe = {
  id: string;
  name: string;
  servings: number;
  /** Logging it logs each of its foods, for what you often have together but don't mix. */
  isApart: boolean;
  /** What the finished dish weighs, in grams. Null until someone has weighed it. */
  cookedWeight: number | null;
  /** What goes in, added up, with a milliliter as a gram. Null when some of it has no known weight. */
  rawWeight: number | null;
  /** The page that says how it's made, when it came from one. */
  address: string | null;
  ingredients: Ingredient[];
};

const servingPortion = (id: string) => `${id}:serving`;

export function createRecipe(db: Db, name: string): string {
  const id = newId(db);
  db.runSync(
    "INSERT INTO food (id, kind, name, basis_unit, source) VALUES (?, 'recipe', ?, 'serving', 'user')",
    id,
    name,
  );
  db.runSync('INSERT INTO recipe (food_id) VALUES (?)', id);
  workOut(db, id);
  return id;
}

/** The newest version of a recipe, whichever version `id` is. */
export function getRecipe(db: Db, id: string): Recipe | null {
  const newest = newestVersion(db, id);
  const recipe = db.getFirstSync<Omit<Recipe, 'rawWeight' | 'ingredients' | 'isApart'> & { apart: number }>(
    `SELECT f.id, f.name, r.servings, r.is_apart AS apart, r.cooked_weight AS cookedWeight, r.instructions AS address
     FROM recipe r JOIN food f ON f.id = r.food_id WHERE f.id = ? AND f.deleted_at IS NULL`,
    newest,
  );
  if (!recipe) return null;
  const ingredients = db.getAllSync<Ingredient>(
    `${ingredientRows} WHERE i.recipe_id = ? GROUP BY i.id ORDER BY i.position`,
    newest,
  );
  const { apart, ...rest } = recipe;
  return { ...rest, isApart: apart === 1, ingredients, rawWeight: addWeights(ingredients) };
}

const ingredientRows = `
  SELECT i.id, i.food_id AS foodId, f.name, f.brand, i.portion_id AS portionId, p.name AS portion, i.quantity,
         i.amount, f.basis_unit AS unit, ${macroColumns('n', 'i.amount / 100')}, ${partialColumn('n')}
  FROM recipe_item i
  JOIN food f ON f.id = i.food_id
  LEFT JOIN food_portion p ON p.id = i.portion_id
  LEFT JOIN food_nutrient n ON n.food_id = i.food_id AND n.nutrient_id IN (203, 204, 205, 208, 291)`;

/** One ingredient, as it is in the newest version of its recipe. */
export function getIngredient(db: Db, id: string): Ingredient | null {
  const now = newestItem(db, id);
  return now === null ? null : db.getFirstSync<Ingredient>(`${ingredientRows} WHERE i.id = ? GROUP BY i.id`, now);
}

/** A new version of a recipe has ingredients with ids of their own, in the same places. */
function newestItem(db: Db, id: string): string | null {
  const now = db.getFirstSync<{ id: string }>(
    `SELECT now.id FROM recipe_item old
     JOIN food r ON r.id = old.recipe_id
     JOIN recipe_item now ON now.recipe_id = coalesce(r.replaced_by, r.id) AND now.position = old.position
     WHERE old.id = ?`,
    id,
  );
  return now?.id ?? null;
}

function addWeights(items: { amount: number; unit: FoodUnit }[]): number | null {
  if (items.length === 0 || items.some(({ unit }) => unit === 'serving')) return null;
  return items.reduce((sum, { amount }) => sum + amount, 0);
}

/** Whether a food can go in a recipe: anything but the recipe itself, or a dish that has it inside. */
export const canGoIn = (db: Db, foodId: string, recipeId: string) =>
  db.getFirstSync(
    `WITH RECURSIVE inside (id) AS (
       SELECT ? UNION SELECT i.food_id FROM recipe_item i JOIN inside ON i.recipe_id = inside.id)
     SELECT 1 FROM inside WHERE id = ?`,
    foodId,
    newestVersion(db, recipeId),
  ) === null;

/** Changes a recipe and works it out again. Returns its id, which is new if earlier days had the old one. */
function change(db: Db, recipeId: string, today: Day, edit: (id: string) => void): string {
  let id = newestVersion(db, recipeId);
  const isInHistory =
    db.getFirstSync(
      'SELECT 1 FROM diary_entry WHERE food_id = ? AND log_date < ? AND deleted_at IS NULL',
      id,
      today,
    ) !== null;
  if (isInHistory) {
    id = copyRecipe(db, id);
    moveEntries(db, id, today);
  }
  edit(id);
  workOut(db, id);
  updateRecipes(db, id, today);
  return id;
}

/** A new version with everything the old one has. The ingredients get ids of their own. */
function copyRecipe(db: Db, oldId: string): string {
  const id = newId(db);
  db.runSync(
    `INSERT INTO food (id, kind, name, basis_unit, source, is_favourite)
     SELECT ?, kind, name, basis_unit, source, is_favourite FROM food WHERE id = ?`,
    id,
    oldId,
  );
  db.runSync(
    `INSERT INTO recipe (food_id, servings, cooked_weight, instructions, is_apart)
     SELECT ?, servings, cooked_weight, instructions, is_apart FROM recipe WHERE food_id = ?`,
    id,
    oldId,
  );
  db.runSync('UPDATE food SET replaced_by = ? WHERE id = ? OR replaced_by = ?', id, oldId, oldId);
  for (const { old } of db.getAllSync<{ old: string }>(
    'SELECT id AS old FROM recipe_item WHERE recipe_id = ?',
    oldId,
  )) {
    db.runSync(
      `INSERT INTO recipe_item (id, recipe_id, food_id, portion_id, quantity, amount, position)
       SELECT ?, ?, food_id, portion_id, quantity, amount, position FROM recipe_item WHERE id = ?`,
      newId(db),
      id,
      old,
    );
  }
  workOut(db, id);
  return id;
}

/** Adds up the ingredients and spreads them over the finished dish. */
function workOut(db: Db, id: string) {
  const { servings, cooked } = db.getFirstSync<{ servings: number; cooked: number | null }>(
    'SELECT servings, cooked_weight AS cooked FROM recipe WHERE food_id = ?',
    id,
  )!;
  const items = db.getAllSync<{ amount: number; unit: FoodUnit }>(
    'SELECT i.amount, f.basis_unit AS unit FROM recipe_item i JOIN food f ON f.id = i.food_id WHERE i.recipe_id = ?',
    id,
  );
  // With no weight to go by, the dish is so many servings, and can only be logged that way.
  const weight = cooked ?? addWeights(items);
  const unit: FoodUnit = weight === null ? 'serving' : 'g';
  const size = weight ?? servings;

  db.runSync('DELETE FROM food_nutrient WHERE food_id = ?', id);
  db.runSync(
    `INSERT INTO food_nutrient (food_id, nutrient_id, per_100, is_partial)
     SELECT ?, n.nutrient_id, sum(n.per_100 * i.amount) / ?, max(n.is_partial) OR count(*) < ?
     FROM recipe_item i JOIN food_nutrient n ON n.food_id = i.food_id WHERE i.recipe_id = ? GROUP BY n.nutrient_id`,
    id,
    size,
    items.length,
    id,
  );

  const portion = servingPortion(id);
  const before = db.getFirstSync<{ amount: number }>('SELECT amount FROM food_portion WHERE id = ?', portion);
  // What was logged by weight can't stay that way when the weight isn't known anymore, so it turns into servings.
  if (unit === 'serving' && before) {
    for (const table of ['diary_entry', 'recipe_item']) {
      db.runSync(
        `UPDATE ${table} SET portion_id = ?, quantity = amount / ? WHERE food_id = ? AND portion_id IS NULL`,
        portion,
        before.amount,
        id,
      );
    }
  }
  db.runSync('UPDATE food SET basis_unit = ? WHERE id = ?', unit, id);
  db.runSync(
    `INSERT INTO food_portion (id, food_id, name, amount, position) VALUES (?, ?, '1 serving', ?, 0)
     ON CONFLICT (id) DO UPDATE SET amount = excluded.amount`,
    portion,
    id,
    size / servings,
  );
  db.runSync('UPDATE diary_entry SET amount = quantity * ? WHERE portion_id = ?', size / servings, portion);
}

/** Brings recipes up to date after one of their ingredients changed, and the recipes those are in. */
export function updateRecipes(db: Db, foodId: string, today: Day) {
  const uses = db.getAllSync<{ recipe: string }>(
    `SELECT DISTINCT i.recipe_id AS recipe
     FROM recipe_item i JOIN food f ON f.id = i.food_id JOIN food r ON r.id = i.recipe_id
     WHERE (f.id = ? OR f.replaced_by = ?) AND r.replaced_by IS NULL AND r.deleted_at IS NULL`,
    foodId,
    foodId,
  );
  for (const { recipe } of uses) {
    change(db, recipe, today, (id) => {
      const items = db.getAllSync<Amount & { item: string; oldId: string }>(
        `SELECT i.id AS item, i.food_id AS oldId, i.portion_id AS portionId, i.quantity, i.amount
         FROM recipe_item i JOIN food f ON f.id = i.food_id WHERE i.recipe_id = ? AND (f.id = ? OR f.replaced_by = ?)`,
        id,
        foodId,
        foodId,
      );
      for (const { item, oldId, ...amount } of items) {
        const portion =
          amount.portionId === null
            ? null
            : db.getFirstSync<{ amount: number }>('SELECT amount FROM food_portion WHERE id = ?', amount.portionId);
        // The portion itself can have changed size, when it's a recipe inside a recipe.
        const same =
          oldId === foodId
            ? { ...amount, amount: portion ? amount.quantity * portion.amount : amount.amount }
            : sameAmount(db, amount, oldId, foodId);
        if (same) setItem(db, item, foodId, same);
      }
    });
  }
}

function setItem(db: Db, item: string, foodId: string, { portionId, quantity, amount }: Amount) {
  db.runSync(
    'UPDATE recipe_item SET food_id = ?, portion_id = ?, quantity = ?, amount = ? WHERE id = ?',
    foodId,
    portionId,
    quantity,
    amount,
    item,
  );
}

export function addIngredient(db: Db, ref: Db, recipeId: string, foodId: string, amount: Amount, today: Day): string {
  if (!canGoIn(db, foodId, recipeId)) throw new Error('A recipe can’t be one of its own ingredients.');
  keepFood(db, ref, foodId);
  return change(db, recipeId, today, (id) => {
    const { next } = db.getFirstSync<{ next: number }>(
      'SELECT coalesce(max(position), -1) + 1 AS next FROM recipe_item WHERE recipe_id = ?',
      id,
    )!;
    insertItem(db, id, foodId, amount, next);
  });
}

function insertItem(db: Db, recipeId: string, foodId: string, amount: Amount, position: number) {
  db.runSync(
    `INSERT INTO recipe_item (id, recipe_id, food_id, portion_id, quantity, amount, position)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    newId(db),
    recipeId,
    foodId,
    amount.portionId,
    amount.quantity,
    amount.amount,
    position,
  );
}

function changeItem(db: Db, itemId: string, today: Day, edit: (item: string) => void) {
  const item = db.getFirstSync<{ recipe: string }>('SELECT recipe_id AS recipe FROM recipe_item WHERE id = ?', itemId);
  if (!item) return;
  change(db, item.recipe, today, () => {
    const now = newestItem(db, itemId);
    if (now !== null) edit(now);
  });
}

export function changeIngredient(db: Db, itemId: string, amount: Amount, today: Day) {
  changeItem(db, itemId, today, (item) =>
    db.runSync(
      'UPDATE recipe_item SET portion_id = ?, quantity = ?, amount = ? WHERE id = ?',
      amount.portionId,
      amount.quantity,
      amount.amount,
      item,
    ),
  );
}

type Removed = Amount & { recipeId: string; foodId: string; position: number };

/** Returns what it takes to put it back. */
export function removeIngredient(db: Db, itemId: string, today: Day): Removed | null {
  const now = newestItem(db, itemId);
  const removed =
    now === null
      ? null
      : db.getFirstSync<Removed>(
          `SELECT recipe_id AS recipeId, food_id AS foodId, position, portion_id AS portionId, quantity, amount
           FROM recipe_item WHERE id = ?`,
          now,
        );
  changeItem(db, itemId, today, (item) => db.runSync('DELETE FROM recipe_item WHERE id = ?', item));
  return removed;
}

/** Puts it back where it was in the list. */
export function restoreIngredient(db: Db, { recipeId, foodId, position, ...amount }: Removed, today: Day) {
  change(db, recipeId, today, (id) => insertItem(db, id, foodId, amount, position));
}

export function setServings(db: Db, recipeId: string, servings: number, today: Day) {
  change(db, recipeId, today, (id) => db.runSync('UPDATE recipe SET servings = ? WHERE food_id = ?', servings, id));
}

export function setCookedWeight(db: Db, recipeId: string, grams: number | null, today: Day) {
  change(db, recipeId, today, (id) => db.runSync('UPDATE recipe SET cooked_weight = ? WHERE food_id = ?', grams, id));
}

/** A name doesn't change any numbers, so every version gets it. */
export function renameRecipe(db: Db, recipeId: string, name: string) {
  const id = newestVersion(db, recipeId);
  db.runSync('UPDATE food SET name = ? WHERE id = ? OR replaced_by = ?', name, id, id);
}

/** Whether logging it logs each of its foods. Then it's always all of it, so there's nothing to divide or weigh. */
export function setApart(db: Db, recipeId: string, apart: boolean, today: Day) {
  change(db, recipeId, today, (id) =>
    db.runSync(
      `UPDATE recipe SET is_apart = ?1, servings = CASE WHEN ?1 = 1 THEN 1 ELSE servings END,
              cooked_weight = CASE WHEN ?1 = 1 THEN NULL ELSE cooked_weight END WHERE food_id = ?2`,
      apart ? 1 : 0,
      id,
    ),
  );
}

/** Saves foods from the diary under a name, to log them together with one tap. */
export function saveTogether(db: Db, name: string, entryIds: string[]): string {
  const id = createRecipe(db, name);
  db.runSync('UPDATE recipe SET is_apart = 1 WHERE food_id = ?', id);
  entryIds.forEach((entry, position) =>
    db.runSync(
      `INSERT INTO recipe_item (id, recipe_id, food_id, portion_id, quantity, amount, position)
       SELECT ?, ?, food_id, portion_id, quantity, amount, ? FROM diary_entry WHERE id = ?`,
      newId(db),
      id,
      position,
      entry,
    ),
  );
  workOut(db, id);
  return id;
}

/** Logs foods of a recipe one by one: all of them, or only the ones you picked. Returns the new entries' ids. */
export function logApart(db: Db, ref: Db, recipeId: string, day: Day, mealId: string, only?: string[]): string[] {
  return getRecipe(db, recipeId)!
    .ingredients.filter(({ id }) => only === undefined || only.includes(id))
    .map(({ foodId, portionId, quantity, amount }) =>
      addEntry(db, ref, day, mealId, foodId, { portionId, quantity, amount }),
    );
}

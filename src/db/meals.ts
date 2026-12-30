import { type Day, mealForHour } from '../lib/dates.ts';
import { newId, now, type Db } from './types.ts';

export type Meal = { id: string; name: string };

/** What a new diary starts with. */
export const usualMeals: Meal[] = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snacks', name: 'Snacks' },
];

/**
 * Where food waits until you say which meal it was. It's kept as a deleted meal, so it only shows up on
 * days that have food in it, above the others.
 */
export const later: Meal = { id: 'later', name: 'No meal yet' };

/** Has to be there before the first food goes in it. */
export function openLater(db: Db) {
  db.runSync(
    'INSERT OR IGNORE INTO meal (id, name, position, deleted_at) VALUES (?, ?, -1, ?)',
    later.id,
    later.name,
    now(),
  );
}

/** A meal inside a sentence, as in "Add to breakfast". Names of your own stay the way you typed them. */
export const mealInText = (name: string) => (usualMeals.some((meal) => meal.name === name) ? name.toLowerCase() : name);

/** Your meals in order. With a day, also any that you've deleted since but that still has food on it. */
export function getMeals(db: Db, day?: Day): Meal[] {
  return db.getAllSync<Meal>(
    `SELECT id, name FROM meal m
     WHERE deleted_at IS NULL OR EXISTS (
       SELECT 1 FROM diary_entry d WHERE d.meal_id = m.id AND d.log_date = ? AND d.deleted_at IS NULL)
     ORDER BY position, created_at, rowid`,
    day ?? null,
  );
}

/** The meal you're most likely logging at this hour. With other meals than the usual four, it goes by order. */
export function mealAt(meals: Meal[], hour: number): string {
  const usual = mealForHour(hour);
  if (meals.some(({ id }) => id === usual)) return usual;
  const place = { breakfast: 0, lunch: 0.34, dinner: 0.67, snacks: 1 }[usual];
  return meals[Math.round(place * (meals.length - 1))]?.id ?? usual;
}

export function addMeal(db: Db, name: string): string {
  const id = newId(db);
  db.runSync(
    'INSERT INTO meal (id, name, position) VALUES (?, ?, (SELECT coalesce(max(position), 0) + 1 FROM meal))',
    id,
    name,
  );
  return id;
}

export function renameMeal(db: Db, id: string, name: string) {
  db.runSync('UPDATE meal SET name = ? WHERE id = ?', name, id);
}

/** Days that have food in it keep showing it. */
export function removeMeal(db: Db, id: string) {
  db.runSync('UPDATE meal SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Takes that back. */
export function restoreMeal(db: Db, id: string) {
  db.runSync('UPDATE meal SET deleted_at = NULL WHERE id = ?', id);
}

export function moveMeal(db: Db, id: string, direction: 'up' | 'down') {
  const ids = getMeals(db).map((meal) => meal.id);
  const at = ids.indexOf(id);
  const to = at + (direction === 'up' ? -1 : 1);
  if (at < 0 || to < 0 || to >= ids.length) return;
  [ids[at], ids[to]] = [ids[to]!, ids[at]!];
  ids.forEach((each, position) => db.runSync('UPDATE meal SET position = ? WHERE id = ?', position, each));
}

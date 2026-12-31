import { type EatenThere, foodsOf, type FoodThere, isSameFood, waterIn } from '../lib/cronometer.ts';
import type { Day } from '../lib/dates.ts';
import { todayParts } from '../lib/parts.ts';
import { plain } from '../lib/text.ts';
import { getMeals, later, openLater } from './meals.ts';
import { insertFood } from './own-foods.ts';
import { changeSettings, getSettings } from './settings.ts';
import { newId, type Db } from './types.ts';

const source = 'cronometer:';

/** The same for the same entry, so reading a file again never adds it twice. */
function withIds(all: EatenThere[]): Map<EatenThere, string> {
  const seen = new Map<string, number>();
  return new Map(
    all.map((entry) => {
      const { day, meal, name, count, measure } = entry;
      const key = `${source}${day}:${plain(meal)}:${plain(name)}:${count} ${measure}`;
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      return [entry, n === 1 ? key : `${key}:${n}`];
    }),
  );
}

export type FoodPlan = {
  /** What will be added. */
  fresh: EatenThere[];
  firstDay: Day;
  lastDay: Day;
  /** Days that already have food logged in this app. They stay as they are, or everything would count twice. */
  taken: Day[];
  /** How many entries are here from an earlier import. */
  known: number;
};

/** What importing would do. */
export function planFood(db: Db, all: EatenThere[]): FoodPlan {
  const ids = withIds(all);
  type Row = { id: string; day: Day; isGone: number };
  const rowsOf = (table: 'diary_entry' | 'water') =>
    db.getAllSync<Row>(`SELECT id, log_date AS day, deleted_at IS NOT NULL AS isGone FROM ${table}`);
  const [eaten, drunk] = [rowsOf('diary_entry'), rowsOf('water')];
  const here = new Set([...eaten, ...drunk].map(({ id }) => id));
  const daysOf = (rows: Row[]) =>
    new Set(rows.flatMap(({ id, day, isGone }) => (isGone || id.startsWith(source) ? [] : day)));
  const [own, ownWater] = [daysOf(eaten), daysOf(drunk)];
  const days = [...new Set(all.map(({ day }) => day))].sort();
  return {
    fresh: all.filter(
      (entry) =>
        !own.has(entry.day) && !here.has(ids.get(entry)!) && !(ownWater.has(entry.day) && waterIn(entry) !== null),
    ),
    firstDay: days[0] ?? '',
    lastDay: days.at(-1) ?? '',
    taken: days.filter((day) => own.has(day)),
    known: all.filter((entry) => here.has(ids.get(entry)!)).length,
  };
}

type Known = { id: string; per100: Map<number, number> };

/** The version of a food that came with an earlier import. */
function findFood(db: Db, name: string): Known | null {
  const food = db.getFirstSync<{ id: string }>(
    `SELECT id FROM food WHERE source_ref = ? AND source = 'user' AND replaced_by IS NULL AND deleted_at IS NULL`,
    source + name,
  );
  if (!food) return null;
  const rows = db.getAllSync<{ code: number; amount: number }>(
    'SELECT nutrient_id AS code, per_100 AS amount FROM food_nutrient WHERE food_id = ?',
    food.id,
  );
  return { id: food.id, per100: new Map(rows.map(({ code, amount }) => [code, amount])) };
}

function addFood(db: Db, { name, unit, per100 }: FoodThere): string {
  const kept = db.getAllSync<{ id: number }>('SELECT id FROM nutrient').map(({ id }) => id);
  return insertFood(db, {
    ...{ kind: 'custom', name, brand: null, barcode: null, unit, source: 'user', sourceRef: source + name },
    serving: null,
    per100: new Map([...per100].filter(([code]) => kept.includes(code))),
  });
}

/** The portions a food has by now, with the missing ones added. */
function portionIds(db: Db, foodId: string, { portions }: FoodThere): Map<string, string> {
  const has = db.getAllSync<{ id: string; name: string }>(
    'SELECT id, name FROM food_portion WHERE food_id = ? ORDER BY position',
    foodId,
  );
  const ids = new Map(has.map(({ id, name }) => [name, id]));
  for (const { name, amount } of portions) {
    if (ids.has(name)) continue;
    const id = newId(db);
    db.runSync(
      'INSERT INTO food_portion (id, food_id, name, amount, position) VALUES (?, ?, ?, ?, ?)',
      id,
      foodId,
      name,
      amount,
      ids.size,
    );
    ids.set(name, id);
  }
  return ids;
}

const momentOf = ({ day, time }: EatenThere) => new Date(`${day}T${time ?? '12:00'}:00`).toISOString();

/** Puts water with the water. Someone who kept track of it there wants to see it on Today here as well. */
function addDrinks(db: Db, drinks: EatenThere[], ids: Map<EatenThere, string>) {
  if (drinks.length === 0) return;
  for (const drink of drinks) {
    db.runSync(
      'INSERT OR IGNORE INTO water (id, log_date, ml, created_at) VALUES (?, ?, ?, ?)',
      ids.get(drink)!,
      drink.day,
      waterIn(drink)!,
      momentOf(drink),
    );
  }
  const shown = todayParts.shown(getSettings(db).todayParts);
  if (shown.includes('water')) return;
  const at = shown.includes('meals') ? shown.indexOf('meals') : shown.length;
  changeSettings(db, { todayParts: todayParts.toSetting([...shown.slice(0, at), 'water', ...shown.slice(at)]) });
}

/** Adds what isn't here yet, and gives back how many entries that were. */
export function importFood(db: Db, all: EatenThere[]): number {
  const ids = withIds(all);
  const { fresh } = planFood(db, all);
  addDrinks(
    db,
    fresh.filter((entry) => waterIn(entry) !== null),
    ids,
  );
  const foods = fresh.filter((entry) => waterIn(entry) === null);
  const meals = new Map(getMeals(db).map(({ id, name }) => [plain(name), id]));
  if (foods.some(({ meal }) => !meals.has(plain(meal)))) openLater(db);

  /** The newest version of each food, which stands for the older ones in the lists. */
  const newest = new Map<string, string>();
  const eaten = new Map<EatenThere, { foodId: string; portionId: string | null; quantity: number; amount: number }>();
  for (const food of foodsOf(foods)) {
    const known = findFood(db, food.name);
    const isSame = known !== null && isSameFood(known.per100, food.per100);
    const id = isSame ? known.id : addFood(db, food);
    const latest = newest.get(food.name);
    if (latest === undefined) {
      newest.set(food.name, id);
      if (known && !isSame) {
        db.runSync('UPDATE food SET replaced_by = ? WHERE id = ? OR replaced_by = ?', id, known.id, known.id);
      }
    } else if (latest !== id) {
      db.runSync('UPDATE food SET replaced_by = ? WHERE id = ?', latest, id);
    }
    const portions = portionIds(db, id, food);
    for (const { entry, portion, quantity, amount } of food.entries) {
      eaten.set(entry, { foodId: id, portionId: portion === null ? null : portions.get(portion)!, quantity, amount });
    }
  }

  // In the order of the file, and each as if it was logged when it was eaten. So a day looks the way it did there, and
  // the lists of recent foods start with the latest.
  for (const entry of foods) {
    const { foodId, portionId, quantity, amount } = eaten.get(entry)!;
    const at = momentOf(entry);
    db.runSync(
      `INSERT OR IGNORE INTO diary_entry
         (id, log_date, meal_id, food_id, portion_id, quantity, amount, logged_at, eaten_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ids.get(entry)!,
      entry.day,
      meals.get(plain(entry.meal)) ?? later.id,
      foodId,
      portionId,
      quantity,
      amount,
      at,
      entry.time,
      at,
    );
  }
  return fresh.length;
}

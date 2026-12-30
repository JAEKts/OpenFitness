import { nearestWord, plain, singular, stem } from '../lib/text.ts';
import { type FoodResult, usdaId } from './foods.ts';
import type { Db } from './types.ts';

/**
 * Finds a built-in food. The everyday ones come first, with one line for each: data/foods.txt says
 * which of USDA's entries that is. The rest of USDA's lists, with its sixty kinds of chicken breast, is
 * kept apart, for when someone does want one of those.
 */
export type FoundFoods = {
  foods: FoodResult[];
  /** The other entries that match. */
  kinds: FoodResult[];
  /**
   * What was likely meant, when no food here has all the words that were typed: the food with its typos
   * put right, and the words that were left out. "costco glizzy" is a glizzy from Costco.
   */
  guess: { food: string; brand: string } | null;
};

/** They say nothing about which food it is: "a bowl of rice", "mac n cheese". */
const small = new Set('a an and at by for from in n of on or the to with'.split(' '));

function wordsOf(text: string): string[] {
  const all = plain(text).split(' ').filter(Boolean);
  const telling = all.filter((word) => !small.has(word));
  return telling.length > 0 ? telling : all;
}

/** Every word in the everyday foods, read once: some 2,000 of them. */
const wordsIn = new WeakMap<Db, { words: string[]; whole: Set<string> }>();
function knownWords(ref: Db) {
  let known = wordsIn.get(ref);
  if (known === undefined) {
    const words = ref.getAllSync<{ word: string }>('SELECT word FROM word').map(({ word }) => word);
    known = { words, whole: new Set(words.map(stem)) };
    wordsIn.set(ref, known);
  }
  return known;
}

type Lists = Pick<FoundFoods, 'foods' | 'kinds'>;
const nothing: Lists = { foods: [], kinds: [] };
const isAny = ({ foods, kinds }: Lists) => foods.length > 0 || kinds.length > 0;

export function findFoods(db: Db, ref: Db, text: string, limit = 60): FoundFoods {
  const typed = wordsOf(text);
  const found = typed.length === 0 ? nothing : lookFor(db, ref, typed, [], limit);
  if (isAny(found) || typed.length === 0) return { ...found, guess: null };

  const known = knownWords(ref);
  const meant = typed.map((word) =>
    known.words.some((other) => other.startsWith(stem(word))) ? word : nearestWord(word, known.words),
  );
  if (meant.every((word) => word !== null)) {
    const fixed = lookFor(db, ref, meant, [], limit);
    if (isAny(fixed)) return { ...fixed, guess: { food: meant.join(' '), brand: '' } };
  }

  // Leaving words out is a guess already, so the rest has to fit exactly: "pre workout" isn't a pretzel.
  // Only the last word may be unfinished.
  const isWhole = (word: string) => known.whole.has(stem(word));
  const kept = meant.flatMap((word, place) =>
    word !== null && (isWhole(word) || place === typed.length - 1) ? [{ word, place }] : [],
  );
  const guess = (words: typeof kept) => ({
    food: words.map(({ word }) => word).join(' '),
    brand: typed.filter((_, i) => words.every(({ place }) => place !== i)).join(' '),
  });
  // A brand comes first, and parts of it can be words for food: "trader joes orange chicken".
  for (let from = 0; from < kept.length; from++) {
    const rest = kept.slice(from);
    if (from > 0 && rest.some(({ word, place }) => word !== typed[place])) continue; // too much of a guess
    const words = rest.map(({ word }) => word);
    const { foods, kinds } = lookFor(db, ref, words, words.filter(isWhole), limit);
    if (foods.length > 0 || (from === 0 && kinds.length > 0)) return { foods, kinds, guess: guess(rest) };
  }
  return { ...nothing, guess: guess(kept) };
}

/** Finds what has all the words. Those in `exact` have to be there as they are, not as the start of another. */
function lookFor(db: Db, ref: Db, words: string[], exact: string[], limit: number): Lists {
  const { foods, ids } = everydayFoods(db, ref, words, exact);
  const kinds = otherKinds(ref, words, limit + ids.size, exact).filter(({ id }) => !ids.has(id));
  return { foods: foods.slice(0, limit), kinds: kinds.slice(0, limit) };
}

function hasExactly(search: string, words: string[]): boolean {
  if (words.length === 0) return true;
  const own = new Set(search.trim().split(' ').map(singular));
  return words.every((word) => own.has(singular(word)));
}

type Everyday = {
  id: number;
  name: string;
  way: string | null;
  isFirst: number;
  popular: number;
  position: number;
  search: string;
  kcal: number;
};

/** Every word typed has to start a word of the food's name, or of what else people call it. */
function everydayFoods(db: Db, ref: Db, words: string[], exact: string[]): { foods: FoodResult[]; ids: Set<string> } {
  const rows = ref
    .getAllSync<Everyday>(
      `SELECT p.food_id AS id, p.name, p.way, p.is_first AS isFirst, p.popular, p.position, p.search, f.kcal
       FROM plain p JOIN food f ON f.id = p.food_id
       WHERE ${words.map(() => 'p.search LIKE ?').join(' AND ')}`,
      ...words.map((word) => `% ${stem(word)}%`),
    )
    .filter(({ search }) => hasExactly(search, exact));
  if (rows.length === 0) return { foods: [], ids: new Set() };
  const ids = new Set(rows.map(({ id }) => usdaId(id)));

  // A food that's listed both raw and cooked opens the way you logged it last.
  const logged = new Map(
    db
      .getAllSync<{ id: string; at: string }>(
        `SELECT food_id AS id, max(created_at) AS at FROM diary_entry
         WHERE food_id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL GROUP BY food_id`,
        JSON.stringify([...ids]),
      )
      .map(({ id, at }) => [id, at]),
  );
  const at = ({ id }: Everyday) => logged.get(usdaId(id)) ?? '';
  const byFood = new Map<number, Everyday>();
  for (const row of rows) {
    const other = byFood.get(row.position);
    const isBetter = !other || at(row) > at(other) || (at(row) === at(other) && row.isFirst > other.isFirst);
    if (isBetter) byFood.set(row.position, row);
  }
  const foods = [...byFood.values()]
    .map((food) => ({ food, score: fit(words, food) }))
    .sort((a, b) => b.score - a.score || a.food.position - b.food.position)
    .map(({ food: { id, name, way, kcal } }) => ({ id: usdaId(id), name, detail: wayLabel(way), kcal, per: '100 g' }));
  return { foods, ids };
}

const wayLabel = (way: string | null) => way && way.charAt(0).toUpperCase() + way.slice(1);

/** In any order: "rice with chicken" is chicken and rice. */
const sameWords = (a: string[], b: string[]) => [...a].sort().join(' ') === [...b].sort().join(' ');

/** How well a food fits what's typed, from its name down to what people also call it. */
function fit(words: string[], { name, search, popular, position }: Everyday): number {
  const typed = words.map(singular);
  const own = plain(name)
    .split(' ')
    .filter((word) => !small.has(word))
    .map(singular);
  const others = search.trim().split(' ').map(singular);
  // "burger" is most of a hamburger. It only gets this far when the list says people call it that.
  const isPart = (word: string) => own.some((other) => word.length > 4 && other.endsWith(word));
  const points = typed.map((word) => {
    if (own.includes(word) || isPart(word)) return 10;
    if (others.includes(word)) return 8;
    return own.some((other) => other.startsWith(word)) ? 6 : 3; // still typing
  });
  // What a food is comes last in its name: milk chocolate is chocolate, and whole milk is milk.
  const what = singular(plain(name.split(',')[0]!).split(' ').at(-1)!);
  return (
    points.reduce((sum, value) => sum + value, 0) / points.length +
    (sameWords(own, typed) ? 20 : 0) +
    (typed.some((word) => word === what || (isPart(word) && what.endsWith(word))) ? 2 : 0) +
    (popular ? 5 : 0) -
    0.4 * Math.max(0, own.length - typed.length) -
    position / 300
  );
}

/**
 * The same through all of USDA's names. The clues are added up: is this the food itself or something
 * made with it, are the words side by side, and how likely is it to be what anyone means (its weight,
 * worked out in scripts/build-reference.ts).
 */
export function otherKinds(ref: Db, typed: string[], limit: number, exact: string[] = []): FoodResult[] {
  const words = typed.map(stem);
  const whole = typed.map(singular);
  const rows = ref.getAllSync<{
    id: number;
    name: string;
    category: string | null;
    kcal: number | null;
    search: string;
  }>(
    `SELECT id, name, category, kcal, search FROM food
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
  return rows
    .filter(({ search }) => hasExactly(search, exact))
    .map(({ id, name, category, kcal }) => ({ id: usdaId(id), name, detail: category, kcal, per: '100 g' }));
}

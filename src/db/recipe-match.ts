import { type Day } from '../lib/dates.ts';
import { type IngredientLine, isDescription, unitOf, volumes, weights } from '../lib/ingredient.ts';
import { usualPortion } from '../lib/portions.ts';
import { plain, singular } from '../lib/text.ts';
import { findFoods } from './food-search.ts';
import { type Amount, type Food, type FoodResult, getFood, type Portion, waysOf } from './foods.ts';
import { addIngredient, createRecipe, setServings } from './recipes.ts';
import type { Db } from './types.ts';

/** A line of a recipe with the food it stands for, and how much of that. */
export type Match = {
  read: IngredientLine;
  /** Null when there's nothing like it. */
  food: Food | null;
  /** Null when the line doesn't say how much, like "salt to taste". */
  amount: Amount | null;
  /** Whether both of them fit. The others are worth a look. */
  isSure: boolean;
  /** What else it could be. */
  others: FoodResult[];
};

export function matchIngredient(db: Db, ref: Db, read: IngredientLine): Match {
  const found = lookFor(db, ref, read);
  if (!found) return { read, food: null, amount: null, isSure: false, others: [] };
  const [first, ...others] = found.foods;
  const match = matchWith(db, ref, read, wayFor(ref, first!.id, read));
  return { ...match, isSure: match.isSure && found.isSure, others };
}

/** The same with a food that someone picked. */
export function matchWith(db: Db, ref: Db, read: IngredientLine, foodId: string): Omit<Match, 'others'> {
  const food = getFood(db, ref, foodId);
  const measured = food && amountFor(read, food);
  return { read, food, amount: measured?.amount ?? null, isSure: measured?.isSure === true };
}

const wordsOf = (text: string) => plain(text).split(' ').filter(Boolean).map(singular);

/** What recipes call something that the list has under another name, mostly British ones. */
const alsoCalled: [pattern: RegExp, name: string][] = [
  [/\b(double|whipping|thickened) cream\b|^cream$/, 'heavy cream'],
  [/\bsingle cream\b/, 'half and half'],
  [/\bicing sugar\b/, 'powdered sugar'],
  [/\bprawns?\b/, 'shrimp'],
  [/\bbicarb(onate of soda)?\b/, 'baking soda'],
  [/\bcornflour\b/, 'cornstarch'],
  [/\bgherkins?\b/, 'pickles'],
  [/\bbeetroots?\b/, 'beets'],
  [/\bchill(i|is|ies)\b/, 'chili pepper'],
  [/\bparmigiano( reggiano)?\b/, 'parmesan'],
  [/\bground (chuck|sirloin|round)\b/, 'ground beef'],
  [/\b(long|medium|short) grain( white)? rice\b/, 'white rice'],
  [/^(frozen |garden |sweet |baby )*peas$/, 'green peas'],
  [/\b(bread|cake|pastry|strong|self (rising|raising)) flour\b/, 'flour'],
  [/^ground coriander$/, 'spices coriander'],
  [/\bcoriander\b/, 'cilantro'],
  [/^(ground )?cloves?$/, 'spices cloves'],
  [/^dill$/, 'dill weed'],
  [/^vanilla$/, 'vanilla extract'],
  [/^oil$/, 'vegetable oil'],
];
const isSmall = (unit: string | null) => unit !== null && /^(teaspoon|pinch|dash)$/.test(unit);

/**
 * Foods for a line, the best one first. It looks for all of the words, and then for fewer and fewer of them. It's
 * sure when they all count, or when what's left out isn't a food as well: an onion will do for "1 yellow onion", but
 * flour won't for almond flour.
 */
function lookFor(
  db: Db,
  ref: Db,
  { name, unit, line }: IngredientLine,
): { foods: FoodResult[]; isSure: boolean } | null {
  const said = alsoCalled.reduce((text, [pattern, name]) => text.replace(pattern, name), plain(name));
  const words = said.split(' ').filter(Boolean);
  const telling = words.filter((word) => !isDescription(word));
  if (telling.length === 0) return null;
  const find = (some: string[]) => {
    const { guess, ...found } = findFoods(db, ref, some.join(' '), 8);
    return guess === null ? found : { foods: [], kinds: [] };
  };
  const list = ({ foods, kinds }: { foods: FoodResult[]; kinds: FoodResult[] }) => [...foods, ...kinds].slice(0, 9);
  const isPacked = unit === 'can' || unit === 'jar';

  for (const some of [...(isPacked ? [['canned', ...telling]] : []), words, telling]) {
    const found = find(some);
    if (found.foods.length === 0) continue;
    const called = wordsOf(found.foods[0]!.name.split(',')[0]!);
    const isNamed = called.every((word) => [...wordsOf(line), 'canned'].includes(word));
    // "Chicken breast" has chicken in it, but it's not what "1 whole chicken" means. Pasta is, for spaghetti.
    const isNarrower = some.every((word) => called.includes(singular(word)));
    return { foods: list(found), isSure: isNamed || !isNarrower };
  }
  if (isSmall(unit)) {
    const { kinds } = find(['spices', ...telling.filter((word) => word !== 'spices')]);
    if (kinds.length > 0) return { foods: kinds, isSure: true };
  }
  const places = telling.map((_, i) => i).slice(1);
  let guess: FoodResult[] | null = null;
  for (const [some, rest] of [
    ...places.map((i) => [telling.slice(i), telling.slice(0, i)] as const),
    ...places.map((i) => [telling.slice(0, -i), telling.slice(-i)] as const),
  ]) {
    const found = find(some);
    if (found.foods.length === 0) continue;
    if (!rest.some((word) => isFood(word, find))) return { foods: list(found), isSure: true };
    guess ??= list(found);
  }
  // Then rather one of the many others with every word in its name than a food that lacks one.
  const { kinds } = find(telling);
  const foods = kinds.length > 0 ? kinds : guess;
  return foods && { foods, isSure: false };
}

/** Whether a word is a food by itself, such as almond, and not only a kind of one, such as yellow. */
const isFood = (word: string, find: (words: string[]) => { foods: FoodResult[] }): boolean =>
  /^(chicken|turkey|beef|pork|lamb|fish)$/.test(word) || // which the list only has by their parts
  find([word]).foods.some(({ name }) => wordsOf(name.split(',')[0]!).at(-1) === singular(word));

/** Recipes list food raw and dry, and what comes from a can is cooked. */
function wayFor(ref: Db, foodId: string, { line, unit }: IngredientLine): string {
  const ways = waysOf(ref, foodId)?.ways;
  if (!ways) return foodId;
  const isCooked = unit === 'can' || unit === 'jar' || /\b(cooked|canned|roasted|rotisserie|leftover)\b/i.test(line);
  return (ways.find(({ way }) => (way === 'cooked') === isCooked) ?? ways[0]!).id;
}

/** What a portion is measured in: "0.5 cup, diced" is half a cup, and "10 sprigs" ten sprigs. */
function measureOf({ name }: Portion): { count: number; unit: string | null } {
  const [, count = '', rest = ''] = /^(\d*\.?\d+) (.*)$/.exec(name) ?? [];
  if (/^fl oz\b/i.test(rest)) return { count: Number(count), unit: 'fl oz' };
  const unit = rest
    .split(/[^a-z]+/i)
    .slice(0, 4) // "1 small or thin slice"
    .map(unitOf)
    .find((one) => one !== null && !(one in weights));
  return { count: Number(count) || 1, unit: unit ?? null };
}

const tidy = (grams: number) => (grams < 10 ? Math.round(grams * 10) / 10 : Math.round(grams));

function amountFor(read: IngredientLine, food: Food): { amount: Amount; isSure: boolean } | null {
  const { quantity, unit, size, grams, line } = read;
  const byWeight = (weight: number, isSure = true) => {
    const amount = tidy(weight);
    return amount > 0 ? { amount: { portionId: null, quantity: amount, amount }, isSure } : null;
  };
  /** So many of a portion, which can itself be more than one of something. */
  const of = (portion: Portion, times: number, isSure = true) =>
    /^1 /.test(portion.name) || !/^[\d.]/.test(portion.name)
      ? { amount: { portionId: portion.id, quantity: times, amount: times * portion.amount }, isSure }
      : byWeight(times * portion.amount, isSure);

  if (grams !== null) return byWeight(grams);
  if (quantity === null || !(quantity > 0)) return null;
  if (unit !== null && unit in weights) return byWeight(quantity * weights[unit]!);

  const portions = food.portions.map((portion) => ({ portion, ...measureOf(portion) }));
  const said = new Set(wordsOf(line));
  /** How many of the words on a portion are in the line: "1 cup, shredded" for shredded cheese. */
  const alike = ({ name }: Portion) => wordsOf(name).filter((word) => said.has(word) && isDescription(word)).length;

  if (unit !== null && unit in volumes) {
    const [best] = portions
      .filter((one) => one.unit !== null && one.unit in volumes)
      .sort((a, b) => Number(b.unit === unit) - Number(a.unit === unit) || alike(b.portion) - alike(a.portion));
    if (!best) return byWeight(quantity * volumes[unit]!, false); // as if it was water
    if (best.unit === unit) return of(best.portion, quantity / best.count);
    return byWeight(((quantity * volumes[unit]!) / (best.count * volumes[best.unit!]!)) * best.portion.amount);
  }

  // Cans and packages come in all sizes, so this is a guess unless the line says how much is in one.
  if (unit !== null && packs.has(unit)) {
    const [pack] = portions.filter((one) => one.unit === unit);
    return pack ? of(pack.portion, quantity / pack.count, false) : byWeight(quantity * 400, false);
  }

  const own = new Set(wordsOf(food.name.split(',')[0]!));
  /** How well a portion is one of them, whole. A plum tomato isn't, unless the line has one. */
  const fit = ({ name }: Portion) => {
    if (/amount/i.test(name)) return -9;
    const words = wordsOf(name.replace(/^1 /, '').replace(/[(,\d].*/, ''));
    return words.reduce((points, word) => {
      if (word === size) return points + 6;
      if (/^(medium|regular|whole|each|fruit)$/.test(word)) return points + 2;
      const part = [...own].find((other) => word.endsWith(other)); // also "sweetpotato"
      if (part) return points + (said.has(part) ? 5 : 1);
      return points - (said.has(word) || word === unit ? 0 : 4);
    }, 0);
  };
  const [best] = portions.filter((one) => one.unit === unit).sort((a, b) => fit(b.portion) - fit(a.portion));
  if (best && (unit !== null || fit(best.portion) > 0)) return of(best.portion, quantity / best.count);
  const rough = unit === 'head' && own.has('garlic') ? 40 : roughly[unit ?? ''];
  if (rough) return byWeight(quantity * rough, false);
  const usual = usualPortion(food.portions);
  return usual ? of(usual, quantity, false) : null;
}

/** About how many grams these are, for vegetables and herbs. A guess, but closer than what someone eats at once. */
const roughly: Record<string, number> = { bunch: 100, head: 500, handful: 30, knob: 15 };

const packs = new Set(['can', 'jar', 'package', 'container', 'box', 'bag', 'bottle', 'carton', 'tub', 'block']);

/** Makes a recipe of what was found. `address` is the page that says how it's made. */
export function saveMatches(
  db: Db,
  ref: Db,
  recipe: { name: string; servings: number; address: string | null },
  items: { foodId: string; amount: Amount }[],
  today: Day,
): string {
  const id = createRecipe(db, recipe.name);
  setServings(db, id, recipe.servings, today);
  db.runSync('UPDATE recipe SET instructions = ? WHERE food_id = ?', recipe.address, id);
  for (const { foodId, amount } of items) addIngredient(db, ref, id, foodId, amount, today);
  return id;
}

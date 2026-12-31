import { showNumber } from './numbers.ts';
import { singular } from './text.ts';

/** Portion words that take a plural. Sizes such as "large" and short forms such as "oz" don't. */
const counted = new Set(
  (
    'bagel ball bar biscuit bottle bowl bowlful breast burger can chip clove container cookie cracker cup drumstick egg ' +
    'fillet glass handful leg link muffin mug nugget pancake packet package piece pint pouch roll sandwich scoop ' +
    'serving slice spear sprig stalk steak stick strip tablespoon taco teaspoon thigh tortilla wedge wing wrap'
  ).split(' '),
);

/** "1 large" twice is "2 large", and "1 cup, sliced" twice is "2 cups, sliced". */
export function portionText(name: string, quantity: number): string {
  const amount = showNumber(quantity, 2);
  const single = /^1 (?!\d)(.+)$/.exec(name)?.[1]; // but not "1 1/2 pieces"
  if (single === undefined) return quantity === 1 ? name : `${amount} × ${name.toLowerCase()}`;
  if (quantity <= 1) return `${amount} ${single}`;
  // Only the last word before a comma or bracket is the thing being counted.
  const [, thing = '', detail = ''] = /^([^,(]*[^,(\s])(.*)$/s.exec(single) ?? [];
  const word = thing.split(' ').at(-1) ?? '';
  if (!counted.has(word.toLowerCase())) return `${amount} ${single}`;
  return `${amount} ${thing}${/(s|x|ch|sh)$/.test(word) ? 'es' : 's'}${detail}`;
}

/**
 * One of what a label counts by the handful: "3 cookies" of 34 g makes "1 cookie" of 11.3 g, and
 * "2/3 cup" makes "1 cup". Null when the serving is one already, or isn't a plain number of things.
 */
export function oneOf(name: string, amount: number): { name: string; amount: number } | null {
  const [, whole = '', top = '', bottom = '', things = ''] =
    /^(\d*\.?\d*)? ?(?:(\d+)\/(\d+) )?([a-z][a-z ]*)$/i.exec(name) ?? [];
  const count = Number(whole) + (bottom === '' ? 0 : Number(top) / Number(bottom));
  if (/^(|.|of|th)( |$)/.test(things) || !(count > 0) || count === 1) return null; // also "1/24 th" and "40 z"
  return { name: `1 ${things.split(' ').map(singular).join(' ')}`, amount: amount / count };
}

/** What USDA goes by for someone who only says "some grapes". It has this name since scripts/usda.ts. */
const typicalAmount = 'Typical amount';

/**
 * The portion to start with. Many of USDA's everyday foods list a single berry or a whole cup of butter first. The
 * typical amount is a better start, and by its own name if it has one: "1 tablespoon", or "1 medium" for an apple.
 */
export function usualPortion<T extends { name: string; amount: number }>(portions: T[]): T | undefined {
  const typical = portions.find(({ name }) => name === typicalAmount);
  if (!typical) return portions[0];
  const off = ({ amount }: T) => Math.abs(Math.log(amount / typical.amount));
  const named = portions.filter(({ name }) => !/\bamount\b/i.test(name));
  const [near] = named.sort((a, b) => off(a) - off(b));
  return near && off(near) < Math.log(1.15) ? near : typical;
}

/** What a food is measured in. One with no known weight, such as a restaurant's burger, goes by the serving. */
export type FoodUnit = 'g' | 'ml' | 'serving';

const weightText = (amount: number, unit: FoodUnit) => `${showNumber(amount, amount < 10 ? 1 : 0)} ${unit}`;

/** How much of a food it is: "2 large (100 g)", "1 can (355 ml)", "2 servings", or just "150 g". */
export function amountText(portion: string | null, quantity: number, amount: number, unit: FoodUnit): string {
  if (unit === 'serving') return portionText(portion ?? '1 serving', quantity);
  const weight = weightText(amount, unit);
  return portion === null ? weight : `${portionText(portion, quantity)} (${weight})`;
}

type HowMuch = { portion: string | null; quantity: number; amount: number; unit: FoodUnit };

/** The same without the weight of a portion, for lists: "2 large", "1 banana", or "150 g". */
export const plainAmount = ({ portion, quantity, amount, unit }: HowMuch): string =>
  unit !== 'serving' && (portion === null || portion === typicalAmount)
    ? weightText(amount, unit)
    : portionText(portion ?? '1 serving', quantity);

/** The same in a word or two, beside the name of the food: "2 large", "150 g", and for one banana just "1". */
export function shortAmount(food: string, much: HowMuch): string {
  const thing = /^1 ([a-z]+)$/i.exec(much.portion ?? '')?.[1]?.toLowerCase();
  if (
    thing &&
    food
      .toLowerCase()
      .split(/[^a-z]+/)
      .map(singular)
      .includes(thing)
  )
    return showNumber(much.quantity, 2);
  return plainAmount(much);
}

/** One press of plus or minus. Portions go by quarters below one and whole numbers above it. */
export function stepQuantity(quantity: number, up: boolean, byWeight: boolean): number {
  if (byWeight) {
    const next = up ? Math.floor(quantity / 10) * 10 + 10 : Math.ceil(quantity / 10) * 10 - 10;
    return Math.max(next, 1);
  }
  if (up) return quantity < 1 ? Math.floor(quantity * 4) / 4 + 0.25 : Math.floor(quantity) + 1;
  return quantity > 1 ? Math.ceil(quantity) - 1 : Math.max(Math.ceil(quantity * 4) / 4 - 0.25, 0.25);
}

export const foodsText = (count: number) => (count === 1 ? '1 food' : `${showNumber(count)} foods`);

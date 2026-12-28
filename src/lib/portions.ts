import { showNumber } from './numbers.ts';

/** Portion words that take a plural. Sizes such as "large" and short forms such as "oz" don't. */
const counted = new Set(
  ('bagel ball bar biscuit bottle bowl bowlful breast burger can chip container cookie cracker cup drumstick egg ' +
    'fillet glass handful leg link muffin mug nugget pancake packet package piece pint pouch roll sandwich scoop ' +
    'serving slice spear stalk steak stick strip tablespoon taco teaspoon thigh tortilla wedge wing wrap')
    .split(' '),
);

/** "1 large" twice is "2 large", and "1 cup, sliced" twice is "2 cups, sliced". */
export function portionText(name: string, quantity: number): string {
  const amount = showNumber(quantity, 2);
  const single = /^1 (.+)$/.exec(name)?.[1];
  if (single === undefined) return quantity === 1 ? name : `${amount} × ${name.toLowerCase()}`;
  if (quantity <= 1) return `${amount} ${single}`;
  // Only the last word before a comma or bracket is the thing being counted.
  const [, thing = '', detail = ''] = /^([^,(]*[^,(\s])(.*)$/s.exec(single) ?? [];
  const word = thing.split(' ').at(-1) ?? '';
  if (!counted.has(word.toLowerCase())) return `${amount} ${single}`;
  return `${amount} ${thing}${/(s|x|ch|sh)$/.test(word) ? 'es' : 's'}${detail}`;
}

/** What the diary shows under a food: "2 large (100 g)", or just "150 g". */
export function amountText(portion: string | null, quantity: number, grams: number): string {
  const weight = `${showNumber(grams, grams < 10 ? 1 : 0)} g`;
  return portion === null ? weight : `${portionText(portion, quantity)} (${weight})`;
}

/** One press of plus or minus. Portions go by quarters below one and whole numbers above it. */
export function stepQuantity(quantity: number, up: boolean, inGrams: boolean): number {
  if (inGrams) {
    const next = up ? Math.floor(quantity / 10) * 10 + 10 : Math.ceil(quantity / 10) * 10 - 10;
    return Math.max(next, 1);
  }
  if (up) return quantity < 1 ? Math.floor(quantity * 4) / 4 + 0.25 : Math.floor(quantity) + 1;
  return quantity > 1 ? Math.ceil(quantity) - 1 : Math.max(Math.ceil(quantity * 4) / 4 - 0.25, 0.25);
}

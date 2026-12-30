/** Reads data/foods.txt, which says what people call a food and which of USDA's entries it is. */
import { plain } from '../src/lib/text.ts';

/** Cooking changes the weight, so 100 g of raw chicken isn't 100 g of cooked chicken. */
export type Way = 'cooked' | 'raw' | 'dry';
export type PlainFood = {
  name: string;
  /** Goes ahead of others that match a search just as well. */
  popular: boolean;
  /** One entry of USDA's, or the same food both ways. The first one is what opens first. */
  ways: { way: Way | null; usda: string }[];
  /** Other words that people type for it. */
  also: string;
};

export function readPlainFoods(text: string): PlainFood[] {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'))
    .map((line) => {
      const [first = '', ...rest] = line.split(' | ').map((part) => part.trim());
      const food: PlainFood = { name: first.replace(/^\*\s*/, ''), popular: first.startsWith('*'), ways: [], also: '' };
      for (const part of rest) {
        const [, label, value] = /^(cooked|raw|dry|also): (.*)$/.exec(part) ?? [];
        if (label === 'also') food.also = value!;
        else food.ways.push({ way: (label as Way | undefined) ?? null, usda: value ?? part });
      }
      if (food.name === '' || food.ways.length === 0 || food.ways.length > 2) {
        throw new Error(`data/foods.txt has a line that can't be read: ${line}`);
      }
      return food;
    });
}

const saysWay: Record<Way, string> = { cooked: 'cooked', raw: 'raw uncooked fresh', dry: 'dry uncooked' };

/** What a search looks at: the name, its words joined in pairs for "hotdog", and the other words for it. */
export function searchText({ name, also }: PlainFood, way: Way | null): string {
  const words = plain(name).split(' ');
  const joined = words.slice(1).map((word, i) => words[i] + word);
  return ` ${[...words, ...joined, way && saysWay[way], plain(also)].filter(Boolean).join(' ')} `;
}

/** Everyday words that USDA doesn't use, for finding the rest of its entries. */
export const alsoCalled: [foods: RegExp, words: string][] = [
  [/^Soft drink, cola/, 'coke pepsi'],
  [/^Soft drink/, 'soda pop'],
  [/^Peppers, (sweet|red|green)/, 'bell pepper peppers capsicum'],
  [/^(Hamburger|Cheeseburger)/, 'burger'],
  [/^Pasta, (whole grain, )?cooked$/, 'spaghetti penne macaroni noodles'],
  [/^Macaroni or noodles with cheese/, 'mac and cheese'],
  [/^Bread, sour dough/, 'sourdough'],
  [/^Nutritional powder mix/, 'protein powder shake'],
  [/^Mayonnaise/, 'mayo'],
  [/^Chickpeas/, 'garbanzo'],
  [/^Oatmeal/, 'porridge'],
  [/^Yogurt/, 'yoghurt'],
  [/^Potato chips/, 'crisps'],
  [/^Shrimp/, 'prawns'],
  [/^(Beef|Turkey|Chicken|Pork|Lamb), ground/, 'mince minced'],
  [/^Doughnut/, 'donut'],
  [/hot dog/i, 'hotdog glizzy'],
  [/omelet/i, 'omelette'],
];

/** "McDONALD'S, BIG MAC" shouts. "McDonald's, Big Mac" doesn't. */
export const calmName = (name: string) =>
  name.replace(/\b(Mc)?([A-Z][A-Z'’]{2,})\b/g, (word, mc: string | undefined, rest: string) =>
    /^(KFC|BBQ|IHOP|BLT|USDA)$/.test(word) ? word : (mc ?? '') + rest.charAt(0) + rest.slice(1).toLowerCase(),
  );

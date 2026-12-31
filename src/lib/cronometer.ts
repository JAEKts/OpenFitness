import { readCsv } from './csv.ts';
import type { Day } from './dates.ts';
import { readNumber, startAt } from './imported.ts';

/** A food someone logged in Cronometer, with everything that was in that much of it. */
export type EatenThere = {
  day: Day;
  /** "17:30", or null when Cronometer had no time for it. */
  time: string | null;
  meal: string;
  name: string;
  /** "1.5" and "cup, chopped", or "150" and "g". */
  count: number;
  measure: string;
  /** By USDA's numbers, in the units that USDA uses for them. What Cronometer doesn't know isn't in here. */
  nutrients: Map<number, number>;
};

/** Cronometer's names without the unit, USDA's number for each, and its unit there. */
const columns: Record<string, [code: number, unit: 'kcal' | 'g' | 'mg' | 'mcg']> = {
  energy: [208, 'kcal'],
  protein: [203, 'g'],
  carbs: [205, 'g'],
  fiber: [291, 'g'],
  sugars: [269, 'g'],
  'added sugars': [539, 'g'],
  fat: [204, 'g'],
  saturated: [606, 'g'],
  'trans-fats': [605, 'g'],
  monounsaturated: [645, 'g'],
  polyunsaturated: [646, 'g'],
  cholesterol: [601, 'mg'],
  alcohol: [221, 'g'],
  caffeine: [262, 'mg'],
  water: [255, 'g'],
  'vitamin a': [320, 'mcg'],
  'b1 (thiamine)': [404, 'mg'],
  'b2 (riboflavin)': [405, 'mg'],
  'b3 (niacin)': [406, 'mg'],
  'b5 (pantothenic acid)': [410, 'mg'],
  'b6 (pyridoxine)': [415, 'mg'],
  folate: [435, 'mcg'],
  'b12 (cobalamin)': [418, 'mcg'],
  'vitamin c': [401, 'mg'],
  'vitamin d': [328, 'mcg'],
  'vitamin e': [323, 'mg'],
  'vitamin k': [430, 'mcg'],
  choline: [421, 'mg'],
  calcium: [301, 'mg'],
  copper: [312, 'mg'],
  iron: [303, 'mg'],
  magnesium: [304, 'mg'],
  manganese: [315, 'mg'],
  phosphorus: [305, 'mg'],
  potassium: [306, 'mg'],
  selenium: [317, 'mcg'],
  sodium: [307, 'mg'],
  zinc: [309, 'mg'],
};
const inMicrograms: Record<string, number> = { g: 1e6, mg: 1e3, mcg: 1, ug: 1 };

/** "Vitamin C (mg)" is USDA's 401, and what's in the column is already in its unit. */
function nutrientOf(heading: string): { code: number; factor: number } | null {
  const [, name = '', written = ''] = /^(.*) \(([^()]+)\)$/.exec(heading.trim()) ?? [];
  const known = columns[name.toLowerCase()];
  if (!known) return null;
  const [code, unit] = known;
  const its = written.toLowerCase().replace(/[µμ]/g, 'u');
  if (unit === 'kcal') return its === 'kcal' ? { code, factor: 1 } : its === 'kj' ? { code, factor: 1 / 4.184 } : null;
  // International units are another thing for every vitamin. For D it's always 40 to a microgram, for A it depends.
  if (its === 'iu') return code === 328 ? { code, factor: 1 / 40 } : null;
  const factor = (inMicrograms[its] ?? NaN) / inMicrograms[unit]!;
  return Number.isNaN(factor) ? null : { code, factor };
}

/** "5:30 PM" or "17:30" as "17:30". */
function readTime(text: string): string | null {
  const [, hour, minute, half] = /^(\d{1,2}):(\d\d)(?::\d\d)?\s*([ap])?\.?m?\.?$/i.exec(text.trim()) ?? [];
  if (hour === undefined || minute === undefined) return null;
  const n = half ? (Number(hour) % 12) + (half.toLowerCase() === 'p' ? 12 : 0) : Number(hour);
  return n < 24 ? `${String(n).padStart(2, '0')}:${minute}` : null;
}

const clean = (text: string) => text.replace(/^\uFEFF/, '').trimStart();
/** Whether a file has the foods of Cronometer's export, from its first line. */
export const isServings = (text: string) => /^[^\r\n]*\bFood Name\b/.test(clean(text));
/** Whether it's the one with a row for each day, which doesn't say what you ate. */
export const isDailyTotals = (text: string) => !isServings(text) && /^[^\r\n]*\bEnergy \(/.test(clean(text));

/** Reads the file from Cronometer's Export Servings: a row for each food in the diary. */
export function readServings(text: string): EatenThere[] {
  const [header = [], ...rows] = readCsv(clean(text));
  const at = (name: string) => header.findIndex((heading) => heading.trim().toLowerCase() === name);
  const [day, time, group, food, amount] = ['day', 'time', 'group', 'food name', 'amount'].map(at) as [
    number,
    number,
    number,
    number,
    number,
  ];
  if (food < 0 || day < 0 || amount < 0) throw new Error('This isn’t the file with your foods from Cronometer.');
  const nutrients = header.map(nutrientOf);
  return rows.flatMap((row) => {
    const date = /^(20\d\d)-(\d\d)-(\d\d)/
      .exec(row[day] ?? '')
      ?.slice(1)
      .map(Number);
    if (!date) throw new Error(`The date “${row[day] ?? ''}” can’t be read.`);
    const name = (row[food] ?? '').trim();
    const [, number = '', measure = ''] = /^\s*([\d.,]+)\s*(.*?)\s*$/.exec(row[amount] ?? '') ?? [];
    const count = readNumber(number) ?? 0;
    if (name === '' || count <= 0) return [];
    const found = new Map<number, number>();
    nutrients.forEach((nutrient, i) => {
      const value = readNumber(row[i]);
      if (nutrient && value !== null) found.set(nutrient.code, value * nutrient.factor);
    });
    if (!found.has(208)) return []; // nothing to count, such as a note
    return {
      day: startAt(date).day,
      time: readTime(row[time] ?? ''),
      meal: (row[group] ?? '').trim(),
      name,
      count,
      measure: measure || 'serving',
      nutrients: found,
    };
  });
}

const weights: Record<string, number> = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
const volumes: Record<string, number> = { ml: 1, l: 1000, 'fl oz': 29.5735 };

const sized = /(\d+(?:[.,]\d+)?)\s?(g|ml|oz|fl oz)\b/;

/**
 * How much one of a measure is: 28 g for "oz" and for "serving - 28 g", and 150 g for "container - each 5.3 oz". Null
 * for a cup of who knows what.
 */
export function sizeOf(measure: string): { amount: number; unit: 'g' | 'ml'; isPlain: boolean } | null {
  const word = measure.toLowerCase().trim();
  if (weights[word]) return { amount: weights[word], unit: 'g', isPlain: true };
  if (volumes[word]) return { amount: volumes[word], unit: 'ml', isPlain: true };
  // With both, the grams are the ones that nobody had to round.
  const [, number, unit = ''] = /(\d+(?:[.,]\d+)?)\s?(g|ml)\b/.exec(word) ?? sized.exec(word) ?? [];
  const count = readNumber(number);
  if (!count) return null;
  return weights[unit]
    ? { amount: count * weights[unit], unit: 'g', isPlain: false }
    : { amount: count * volumes[unit]!, unit: 'ml', isPlain: false };
}

/** Tap water has a few minerals in it. With anything else, it's a drink that merely has water in its name. */
const inWater = new Set([255, 301, 303, 304, 305, 306, 307, 309, 312, 315, 317]);
/** How many milliliters of plain water an entry is, or null when it's something else. */
export function waterIn({ name, count, measure, nutrients }: EatenThere): number | null {
  const isPlain = [...nutrients].every(([code, amount]) => inWater.has(code) || amount < 0.05);
  if (!isPlain || !/\bwater\b/i.test(name)) return null;
  const size = sizeOf(measure);
  return (size ? count * size.amount : nutrients.get(255)) || null;
}

/** "cup, chopped" is a portion of "1 cup, chopped", and "serving - 28 g" is one of "1 serving". */
function portionName(measure: string): string {
  const name = measure
    .replace(/[\s,(–-]*(?:each\s+)?\d+(?:[.,]\d+)?\s?(?:g|ml|oz|fl oz)\b\)?\s*$/i, '')
    .replace(/\s*\(([^)]*)$/, ', $1') // what's left of "serving (1 bar 2.1 oz)"
    .trim();
  return /^\d/.test(name) ? name : `1 ${name || 'serving'}`;
}

/** What every entry of one food comes from, and how much of it each one was. */
export type FoodThere = {
  name: string;
  unit: 'g' | 'ml' | 'serving';
  per100: Map<number, number>;
  /** Each measure that isn't a plain weight, as "1 cup, chopped", with how much one is. */
  portions: { name: string; amount: number }[];
  entries: { entry: EatenThere; portion: string | null; quantity: number; amount: number }[];
};

const macros = [208, 203, 205, 204];
/** Whether so much of a food has what an entry has. The numbers in the file are rounded, so not to the last digit. */
function fits(per100: Map<number, number>, amount: number, { nutrients }: EatenThere): boolean {
  return macros.every((code) => {
    const [has, should] = [nutrients.get(code) ?? 0, ((per100.get(code) ?? 0) * amount) / 100];
    return Math.abs(has - should) <= Math.max(code === 208 ? 3 : 0.4, 0.03 * should);
  });
}

/** Whether two versions of a food are the same one, give or take the rounding. */
export const isSameFood = (one: Map<number, number>, other: Map<number, number>): boolean =>
  macros.every((code) => {
    const [a, b] = [one.get(code) ?? 0, other.get(code) ?? 0];
    return Math.abs(a - b) <= Math.max(code === 208 ? 3 : 0.4, 0.03 * Math.max(a, b));
  });

/** How much of a food an entry was, by its calories, or by a macro when it has none. Null when that says nothing. */
function amountBy(per100: Map<number, number>, { nutrients }: EatenThere): number | null {
  for (const code of macros) {
    const [has, one] = [nutrients.get(code) ?? 0, per100.get(code) ?? 0];
    if (has > 0 && one > 0) return (has / one) * 100;
  }
  return null;
}

/**
 * Puts the entries together by food. A food has a weight when any of its entries says one, and a cup or a slice of
 * it then gets its weight from the calories. A food that changed along the way comes back more than once, the
 * newest first, so every day keeps the numbers it had.
 */
export function foodsOf(all: EatenThere[]): FoodThere[] {
  const byName = new Map<string, EatenThere[]>();
  for (const entry of all) byName.set(entry.name, [...(byName.get(entry.name) ?? []), entry]);
  return [...byName].flatMap(([name, entries]) => {
    const foods: FoodThere[] = [];
    // The latest first, so the food that shows in the lists is the one as it is now.
    let left = [...entries].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    while (left.length > 0) {
      const sizes = left.map(({ measure }) => sizeOf(measure));
      const first = Math.max(
        0,
        sizes.findIndex((size) => size !== null),
      );
      const [base, size] = [left[first]!, sizes[first] ?? null];
      const unit = size?.unit ?? 'serving';
      const baseAmount = base.count * (size?.amount ?? 1);
      const per100 = new Map([...base.nutrients].map(([code, value]) => [code, (value / baseAmount) * 100]));
      const food: FoodThere = { name, unit, per100, portions: [], entries: [] };
      const others: EatenThere[] = [];
      for (const [i, entry] of left.entries()) {
        const own = sizes[i];
        const amount =
          own?.unit === unit
            ? entry.count * own.amount
            : unit === 'serving' && entry.measure === base.measure
              ? entry.count
              : amountBy(per100, entry);
        if (amount === null || !fits(per100, amount, entry)) {
          others.push(entry);
          continue;
        }
        const portion = own?.isPlain ? null : portionName(entry.measure);
        if (portion !== null && !food.portions.some((one) => one.name === portion)) {
          food.portions.push({ name: portion, amount: amount / entry.count });
        }
        food.entries.push({ entry, portion, quantity: portion === null ? amount : entry.count, amount });
      }
      foods.push(food);
      left = others;
    }
    return foods;
  });
}

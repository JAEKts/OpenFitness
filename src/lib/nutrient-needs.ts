import type { Sex } from './needs.ts';

/**
 * How much of each nutrient someone needs in a day, and how much is too much. From the summary tables of the
 * National Academies' Dietary Reference Intakes, as printed in 2019 with new numbers for sodium and potassium:
 * https://nap.nationalacademies.org/read/25353/chapter/28
 */
export type Need = { min: number | null; max: number | null };

/** From 19, 31, 51 and 71 years on. One number is for all of them. */
type ByAge = number | [from19: number, from31: number, from51: number, from71: number];

/** By USDA's numbers: what men and women need, in the unit that USDA uses for it. */
const enough: Record<number, [men: ByAge, women: ByAge]> = {
  291: [[38, 38, 30, 30], [25, 25, 21, 21]], // fiber
  618: [[17, 17, 14, 14], [12, 12, 11, 11]], // linoleic acid, omega-6
  619: [1.6, 1.1], // linolenic acid, omega-3
  320: [900, 700], // vitamin A
  401: [90, 75], // vitamin C
  328: [[15, 15, 15, 20], [15, 15, 15, 20]], // vitamin D
  323: [15, 15], // vitamin E
  430: [120, 90], // vitamin K
  404: [1.2, 1.1], // thiamin
  405: [1.3, 1.1], // riboflavin
  406: [16, 14], // niacin
  410: [5, 5], // pantothenic acid
  415: [[1.3, 1.3, 1.7, 1.7], [1.3, 1.3, 1.5, 1.5]], // vitamin B6
  435: [400, 400], // folate
  418: [2.4, 2.4], // vitamin B12
  421: [550, 425], // choline
  301: [[1000, 1000, 1000, 1200], [1000, 1000, 1200, 1200]], // calcium
  312: [0.9, 0.9], // copper
  303: [8, [18, 18, 8, 8]], // iron
  304: [[400, 420, 420, 420], [310, 320, 320, 320]], // magnesium
  315: [2.3, 1.8], // manganese
  305: [700, 700], // phosphorus
  306: [3400, 2600], // potassium
  317: [55, 55], // selenium
  309: [11, 8], // zinc
}; // prettier-ignore

/**
 * What to stay under. Vitamin E, niacin, folate and magnesium have a limit too, but only for what's in pills or
 * added to food, so eating a lot of them is fine.
 */
const tooMuch: Record<number, ByAge> = {
  307: 2300, // sodium
  262: 400, // caffeine, from the FDA: https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much
  319: 3000, // retinol, the kind of vitamin A that can be too much
  401: 2000,
  328: 100,
  415: 100,
  421: 3500,
  301: [2500, 2500, 2000, 2000],
  312: 10,
  303: 45,
  315: 11,
  305: [4000, 4000, 4000, 3000],
  317: 400,
  309: 40,
};

const at = (value: ByAge, group: number) => (typeof value === 'number' ? value : value[group]!);

/** The most of a day's calories that should come from saturated fat, from the Dietary Guidelines for Americans. */
const saturated = 0.1;

/**
 * The needs of someone of this sex and age who aims for this many calories, by USDA's number for each nutrient.
 * Without a sex, it's the higher one of the two. There are none for people under 19, who grow, and none of it is for
 * a pregnancy.
 */
export function needsFor(sex: Sex | null, age: number | null, kcal: number | null = null): Map<number, Need> {
  const needs = new Map<number, Need>();
  if (age === null || age < 19) return needs;
  const group = age <= 30 ? 0 : age <= 50 ? 1 : age <= 70 ? 2 : 3;
  for (const [code, [men, women]] of Object.entries(enough)) {
    const [his, hers] = [at(men, group), at(women, group)];
    needs.set(Number(code), { min: sex === null ? Math.max(his, hers) : sex === 'male' ? his : hers, max: null });
  }
  for (const [code, limit] of Object.entries(tooMuch)) {
    needs.set(Number(code), { min: needs.get(Number(code))?.min ?? null, max: at(limit, group) });
  }
  if (kcal !== null) needs.set(606, { min: null, max: Math.round((kcal * saturated) / 9) });
  return needs;
}

/** Where the usual target for a nutrient is from, for its page. */
export function usualNeed(code: number): string {
  if (code === 606) return 'The usual limit is a tenth of your calories, from the Dietary Guidelines for Americans.';
  if (code === 262) return 'The usual limit is from the FDA, for healthy adults.';
  if (code in enough || code in tooMuch) return 'What’s usual for your age and sex, from the US National Academies.';
  return 'There’s no usual target for this one.';
}

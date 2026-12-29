import type { Macros } from '../db/foods.ts';

/** The numbers on a US nutrition label that the app asks for, in the order they're printed. */
export const labelLines = [
  { code: 208, name: 'Calories', unit: 'kcal' },
  { code: 204, name: 'Total fat', unit: 'g' },
  { code: 606, name: 'Saturated fat', unit: 'g', part: true },
  { code: 307, name: 'Sodium', unit: 'mg' },
  { code: 205, name: 'Total carbs', unit: 'g' },
  { code: 291, name: 'Fiber', unit: 'g', part: true },
  { code: 269, name: 'Total sugars', unit: 'g', part: true },
  { code: 203, name: 'Protein', unit: 'g' },
] as const;

/**
 * What protein, carbs and fat add up to, when the label's calories are too far from that to be
 * rounding. It means there's a typo, or something the label doesn't show: sugar alcohols and some
 * fiber count for less, and alcohol comes on top. Null when it all fits, or when a number is missing.
 */
export function misfit({ kcal, protein, carbs, fibre, fat }: Macros): { sum: number; isLow: boolean } | null {
  if (kcal === null || protein === null || carbs === null || fat === null) return null;
  const sum = protein * 4 + carbs * 4 + fat * 9;
  const without = sum - Math.min(fibre ?? 0, carbs) * 4; // labels may leave the fiber out of the calories
  const room = Math.max(20, 0.2 * Math.max(kcal, sum));
  if (kcal >= without - room && kcal <= sum + room) return null;
  return { sum: Math.round(sum), isLow: kcal < sum };
}

/** The same in words, for under the numbers. */
export function misfitText(macros: Macros): string | null {
  const found = misfit(macros);
  if (!found) return null;
  const reason = found.isLow ? 'it has sugar alcohols or a lot of fiber' : 'it has alcohol';
  return `Its protein, carbs and fat add up to about ${found.sum} kcal. That can be right if ${reason}. Otherwise a number is wrong.`;
}

/** Points out numbers that can't be right for their weight, such as 40 g of carbs in 4 g. `amount` is that weight. */
export function tooMuchText({ kcal, protein, carbs, fat }: Macros, amount: number, unit: string): string | null {
  const grams = (protein ?? 0) + (carbs ?? 0) + (fat ?? 0);
  // Labels round to whole grams, which adds up on a small serving.
  if (grams <= amount * 1.05 + 1.5 && (kcal ?? 0) <= amount * 9.05 + 5) return null;
  return `That’s more than ${amount} ${unit} can have in it. Check the serving size and the numbers.`;
}

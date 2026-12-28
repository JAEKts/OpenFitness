export type Macro = 'protein' | 'carbs' | 'fat';
export type Grams = Record<Macro, number>;

export const macros: Macro[] = ['protein', 'carbs', 'fat'];
export const kcalPerGram: Grams = { protein: 4, carbs: 4, fat: 9 };

export const macroKcal = (grams: Grams) => macros.reduce((sum, macro) => sum + grams[macro] * kcalPerGram[macro], 0);

/** How much of the energy each one brings, in percent. */
export function toPercent(grams: Grams, kcal: number): Grams {
  const percent = (macro: Macro) => (kcal > 0 ? (grams[macro] * kcalPerGram[macro] * 100) / kcal : 0);
  return { protein: percent('protein'), carbs: percent('carbs'), fat: percent('fat') };
}

export function toGrams(percent: Grams, kcal: number): Grams {
  const grams = (macro: Macro) => (percent[macro] * kcal) / 100 / kcalPerGram[macro];
  return { protein: grams('protein'), carbs: grams('carbs'), fat: grams('fat') };
}

const mostProtein = (kcal: number) => (kcal * 0.35) / 4;

/** Whether 1.6 g for each kilogram would be over 35% of the energy, the top of the recommended range. */
export const proteinIsCapped = (kcal: number, bodyWeightKg: number) => bodyWeightKg * 1.6 > mostProtein(kcal);

/**
 * A starting point: 1.6 g of protein for each kilogram of body weight, or a quarter of the energy
 * without a weigh-in. Fat brings 30% of the energy, and carbs the rest.
 */
export function suggestMacros(kcal: number, bodyWeightKg: number | null): Grams {
  const protein = Math.round(bodyWeightKg ? Math.min(bodyWeightKg * 1.6, mostProtein(kcal)) : (kcal * 0.25) / 4);
  const fat = Math.round((kcal * 0.3) / 9);
  return { protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) };
}

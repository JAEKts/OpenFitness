import { showNumber } from './numbers.ts';
import type { WeightUnit } from './units.ts';

/** Fluid ounces go along with pounds, and milliliters with kilograms. */
const ounce = 29.5735;
export const toMl = (value: number, unit: WeightUnit) => (unit === 'lb' ? value * ounce : value);
export const fromMl = (ml: number, unit: WeightUnit) => (unit === 'lb' ? ml / ounce : ml);
export const waterUnit = (unit: WeightUnit) => (unit === 'lb' ? 'fl oz' : 'ml');

/** Glasses and bottles to tap, in the unit that's shown. */
export const glasses: Record<WeightUnit, number[]> = {
  lb: [8, 12, 16, 20, 24, 32],
  kg: [250, 200, 330, 500, 750, 1000],
};

/** "24 fl oz" or "1,250 ml". */
export const showWater = (ml: number, unit: WeightUnit) =>
  `${showNumber(Math.round(fromMl(ml, unit)))} ${waterUnit(unit)}`;

/**
 * What most people drink in a day who drink enough, next to the water in their food: 3 liters for men and 2.2 for
 * women, from the US National Academies.
 */
export const usualWater = (sex: 'male' | 'female' | null): number =>
  sex === 'female' ? 2200 : sex === 'male' ? 3000 : 2600;

type Own = { waterGoal: string | null; waterGlass: string | null };
export const goalOf = ({ waterGoal }: Own, sex: 'male' | 'female' | null): number =>
  waterGoal === null ? usualWater(sex) : Number(waterGoal);
/** What one press of plus adds. */
export const glassOf = ({ waterGlass }: Own, unit: WeightUnit): number =>
  waterGlass === null ? toMl(glasses[unit][0]!, unit) : Number(waterGlass);

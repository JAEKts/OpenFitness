import { showNumber } from './numbers.ts';

export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi';
export type HeightUnit = 'cm' | 'ft';
/** What someone sees everything in. Changing it doesn't change what's stored. */
export type Units = { weight: WeightUnit; distance: DistanceUnit; height: HeightUnit };

type Chosen = { distance?: DistanceUnit | null; height?: HeightUnit | null };
/** People who lift in pounds think in miles, feet and inches too, unless they say otherwise. */
export const unitsFor = (weight: WeightUnit, { distance, height }: Chosen = {}): Units => ({
  weight,
  distance: distance ?? (weight === 'lb' ? 'mi' : 'km'),
  height: height ?? (weight === 'lb' ? 'ft' : 'cm'),
});

const KG_PER_LB = 0.45359237;
const METRES = { km: 1000, mi: 1609.344 };

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value;
  return from === 'lb' ? value * KG_PER_LB : value / KG_PER_LB;
}

/** A stored weight in the unit you use now: "82.4 kg". */
export function showWeight(value: number, from: WeightUnit, to: WeightUnit, decimals = 1): string {
  return `${showNumber(convertWeight(value, from, to), decimals)} ${to}`;
}

/** Heights are stored in centimetres. */
export function toFeet(cm: number): { feet: number; inches: number } {
  const inches = Math.round(cm / 2.54);
  return { feet: Math.floor(inches / 12), inches: inches % 12 };
}
export const fromFeet = (feet: number, inches: number) => (feet * 12 + inches) * 2.54;

export function showHeight(cm: number, unit: HeightUnit): string {
  const { feet, inches } = toFeet(cm);
  return unit === 'cm' ? `${showNumber(cm)} cm` : `${feet} ft ${inches} in`;
}

/** Only the US lifts in pounds. The UK mixes units, but its gyms use kilograms. */
export function unitForRegion(system: string | null | undefined, region?: string | null): WeightUnit {
  // Phones say which system they use. Browsers don't, so there it goes by country.
  return system === 'us' || (!system && region === 'US') ? 'lb' : 'kg';
}

/** Distances are stored in metres. */
export const toMetres = (value: number, unit: DistanceUnit) => value * METRES[unit];
export const fromMetres = (metres: number, unit: DistanceUnit) => metres / METRES[unit];

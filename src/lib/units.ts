import { showNumber } from './numbers.ts';

export type WeightUnit = 'kg' | 'lb';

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

/** Only the US lifts in pounds. The UK mixes units, but its gyms use kilograms. */
export function unitForRegion(system: string | null | undefined, region?: string | null): WeightUnit {
  // Phones say which system they use. Browsers don't, so there it goes by country.
  return system === 'us' || (!system && region === 'US') ? 'lb' : 'kg';
}

/** Distances are stored in metres and shown in the unit that goes with your weights. */
export const distanceUnit = (unit: WeightUnit) => (unit === 'lb' ? 'mi' : 'km');
export const toMetres = (value: number, unit: WeightUnit) => value * METRES[distanceUnit(unit)];
export const fromMetres = (metres: number, unit: WeightUnit) => metres / METRES[distanceUnit(unit)];

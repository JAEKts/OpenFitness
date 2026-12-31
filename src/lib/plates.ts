import { convertWeight, type WeightUnit } from './units.ts';

/** The plates that most gyms have, the heaviest first. There's always one for each side. */
export const gymPlates: Record<WeightUnit, number[]> = {
  lb: [45, 35, 25, 10, 5, 2.5],
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
};

/** Bars to choose from, the usual one first. */
export const bars: Record<WeightUnit, number[]> = { lb: [45, 35, 25, 15], kg: [20, 15, 10, 7.5] };
const curlBar: Record<WeightUnit, number> = { lb: 25, kg: 10 };

/** The bar that an exercise is done with, or null for one without. `own` is one that was picked for it, in kg. */
export function barFor(equipment: string | null, own: number | null, unit: WeightUnit): number | null {
  if (equipment !== 'barbell' && equipment !== 'e-z curl bar') return null;
  if (own === null) return equipment === 'barbell' ? bars[unit][0]! : curlBar[unit];
  // The same bar, for someone who has switched units since: 20 kg is the one of 45 lb.
  const value = convertWeight(own, 'kg', unit);
  return bars[unit].reduce((near, bar) => (Math.abs(bar - value) < Math.abs(near - value) ? bar : near));
}

/**
 * What to put on each side for a weight, the heaviest plate first. `short` is how much of the weight these plates
 * can't make. Null when the bar alone is heavier.
 */
export function platesFor(weight: number, bar: number, plates: number[]): { side: number[]; short: number } | null {
  if (weight < bar) return null;
  const side: number[] = [];
  let left = (weight - bar) / 2;
  for (const plate of [...plates].sort((a, b) => b - a)) {
    while (left >= plate - 0.001) {
      side.push(plate);
      left -= plate;
    }
  }
  return { side, short: Math.round(left * 2 * 100) / 100 };
}

/** "45, 25 and 5", or "2 × 45 and 5". */
export function listPlates(side: number[]): string {
  const parts = [...new Set(side)].map((plate) => {
    const count = side.filter((one) => one === plate).length;
    return count === 1 ? String(plate) : `${count} × ${plate}`;
  });
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** How far up the weight a warm-up set is, and its reps. With a bar, there's one with nothing on it first. */
const steps: [share: number, reps: number][] = [
  [0.5, 5],
  [0.7, 3],
  [0.85, 2],
];

/**
 * Warm-up sets on the way to a weight: lighter with more reps first, then heavier with fewer. Each one is a weight
 * that the plates can make, or without a bar, one in steps of 5 lb or 2.5 kg. There are fewer for a light weight.
 */
export function warmUpSets(
  weight: number,
  bar: number | null,
  plates: number[],
  unit: WeightUnit,
): { weight: number; reps: number }[] {
  const smallest = plates.length > 0 ? Math.min(...plates) * 2 : 0;
  const step = bar === null || smallest === 0 ? (unit === 'lb' ? 5 : 2.5) : smallest;
  const start = bar ?? 0;
  const sets: { weight: number; reps: number }[] = bar !== null && weight > bar ? [{ weight: bar, reps: 10 }] : [];
  for (const [share, reps] of steps) {
    const wanted = start + Math.round((weight * share - start) / step) * step;
    const above = sets.at(-1)?.weight ?? start;
    if (wanted > above && wanted < weight) sets.push({ weight: wanted, reps });
  }
  return sets;
}

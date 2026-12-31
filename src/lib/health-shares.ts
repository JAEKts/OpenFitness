import type { HealthKind } from '../db/health.ts';

/** What someone can share with the other health apps on the phone, and what Health Connect calls it. */
export const shares = {
  workouts: { label: 'Workouts', kinds: ['workout'] },
  food: { label: 'Food', kinds: ['food'] },
  weight: { label: 'Weight and body fat', kinds: ['weight', 'fat'] },
  water: { label: 'Water', kinds: ['water'] },
} as const satisfies Record<string, { label: string; kinds: readonly HealthKind[] }>;
export type Share = keyof typeof shares;
export const allShares = Object.keys(shares) as Share[];

/** The ones in a setting such as "food,weight", in the order they're listed. */
export const sharesOf = (saved: string | null): Share[] => {
  const chosen = saved?.split(',') ?? [];
  return allShares.filter((share) => chosen.includes(share));
};

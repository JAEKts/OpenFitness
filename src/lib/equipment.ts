/** What you can train with, and what the exercise list calls each. */
const names = {
  Barbell: ['barbell', 'e-z curl bar'],
  Dumbbells: ['dumbbell'],
  Machines: ['machine'],
  Cables: ['cable'],
  Kettlebells: ['kettlebells'],
  Bands: ['bands'],
  'Just your body': ['body only'],
  'Other things': ['other', 'medicine ball', 'exercise ball', 'foam roll'],
} as const;
export type Equipment = keyof typeof names;
export const allEquipment = Object.keys(names) as Equipment[];

const words: [RegExp, Equipment][] = [
  [/dumbbell/i, 'Dumbbells'],
  [/kettlebell/i, 'Kettlebells'],
  [/barbell|ez bar|trap bar/i, 'Barbell'],
  [/smith|machine|plate loaded/i, 'Machines'],
  [/cable/i, 'Cables'],
  [/\bband/i, 'Bands'],
  [/bodyweight/i, 'Just your body'],
];

/** What an exercise is done with. One of your own doesn't say, but its name often does: "Curl (Dumbbell)". */
export function equipmentOf({ name, equipment }: { name: string; equipment: string | null }): Equipment {
  const known = allEquipment.find((kind) => (names[kind] as readonly string[]).includes(equipment ?? ''));
  return known ?? words.find(([word]) => word.test(name))?.[1] ?? 'Other things';
}

/** Saved as names with commas in between. Null for everything, and names from another version are left out. */
export const readEquipment = (saved: string | null): Equipment[] =>
  (saved?.split(',') ?? []).filter((name): name is Equipment => (allEquipment as string[]).includes(name));

/** "Dumbbells", "Dumbbells and bands" or "4 kinds of equipment". */
export function equipmentText(kinds: Equipment[]): string {
  if (kinds.length === 0) return 'Equipment';
  if (kinds.length > 2) return `${kinds.length} kinds of equipment`;
  return kinds.join(' and ').replace(/ and [A-Z]/, (end) => end.toLowerCase());
}

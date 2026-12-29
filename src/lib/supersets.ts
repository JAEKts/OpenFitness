type Grouped = { group: number | null };

/** The exercises of a workout in blocks: a superset is one block, and any other exercise is one by itself. */
export function blocksOf<T extends Grouped>(exercises: T[]): T[][] {
  const blocks: T[][] = [];
  for (const exercise of exercises) {
    const before = blocks.at(-1);
    if (before && exercise.group !== null && before[0]!.group === exercise.group) before.push(exercise);
    else blocks.push([exercise]);
  }
  return blocks;
}

/**
 * How hard a set was. It's kept as RPE, the rate of perceived exertion, where 10 is all you had. Counting the reps
 * you had left is the other way to say it: RPE 8 is two reps left.
 */
export type EffortAs = 'off' | 'rpe' | 'left';

/** What there is to pick, from hard to easy, with the RPE that each one stands for. */
export const effortChoices: Record<Exclude<EffortAs, 'off'>, { rpe: number; label: string }[]> = {
  left: [10, 9, 8, 7, 6].map((rpe) => ({ rpe, label: rpe === 6 ? '4+' : String(10 - rpe) })),
  rpe: [10, 9.5, 9, 8.5, 8, 7.5, 7, 6].map((rpe) => ({ rpe, label: String(rpe) })),
};

/** "RPE 8", or "2 left". */
export function showEffort(rpe: number, as: EffortAs): string {
  if (as !== 'left') return `RPE ${rpe}`;
  const left = 10 - rpe;
  return left >= 4 ? '4+ left' : `${left} left`;
}

/** The same, for a screen reader. */
export function speakEffort(rpe: number, as: EffortAs): string {
  if (as !== 'left') return `effort ${rpe} of 10`;
  const left = 10 - rpe;
  return left >= 4 ? '4 or more reps left' : `${left} ${left === 1 ? 'rep' : 'reps'} left`;
}

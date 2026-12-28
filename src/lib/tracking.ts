/** What an exercise is measured in. Decides which boxes a set shows. */
export type Tracking = 'weight_reps' | 'bodyweight_reps' | 'reps' | 'duration' | 'distance_duration';

export type SetType = 'normal' | 'warmup' | 'drop' | 'failure';

export type SetField = 'weight' | 'reps' | 'distance_m' | 'duration_s';

export type SetNumbers = {
  weight: number | null;
  reps: number | null;
  distance_m: number | null;
  duration_s: number | null;
};

export const trackingLabel: Record<Tracking, string> = {
  weight_reps: 'Weight and reps',
  bodyweight_reps: 'Reps, with optional weight',
  reps: 'Reps only',
  duration: 'Time',
  distance_duration: 'Distance and time',
};

export const setFields: Record<Tracking, SetField[]> = {
  weight_reps: ['weight', 'reps'],
  bodyweight_reps: ['weight', 'reps'],
  reps: ['reps'],
  duration: ['duration_s'],
  distance_duration: ['distance_m', 'duration_s'],
};

/** What still has to be typed before a set can be ticked, or null when it's ready. */
export function missingFrom(tracking: Tracking, set: SetNumbers): string | null {
  const noReps = !set.reps;
  switch (tracking) {
    case 'weight_reps':
      if (set.weight === null && noReps) return 'Enter the weight and reps first.';
      if (set.weight === null) return 'Enter the weight first, or 0 for none.';
      return noReps ? 'Enter the reps first.' : null;
    case 'bodyweight_reps':
    case 'reps':
      return noReps ? 'Enter the reps first.' : null;
    case 'duration':
      return set.duration_s ? null : 'Enter the time first.';
    case 'distance_duration':
      return set.duration_s || set.distance_m ? null : 'Enter a distance or a time first.';
  }
}

import { useLocalSearchParams } from 'expo-router';

import ImportRecipe from '@/app/import-recipe';
import ImportWorkouts from '@/app/import-workouts';
import { getWeightUnit } from '@/db/profile';
import { unpackText } from '@/lib/bytes';
import { readWorkouts } from '@/lib/read-workouts';
import { useQuery } from '@/state/database';

/** Where text from another app comes in: see modules/shared-text. It's a workout, or else it's for a recipe. */
export default function Shared() {
  const { data = '' } = useLocalSearchParams<{ data?: string }>();
  const unit = useQuery(({ db }) => getWeightUnit(db), []);
  const text = unpackText(data);
  return hasWorkouts() ? <ImportWorkouts shared={text} /> : <ImportRecipe shared={text} />;

  function hasWorkouts(): boolean {
    try {
      return readWorkouts(text, unit).workouts.length > 0;
    } catch {
      return false;
    }
  }
}

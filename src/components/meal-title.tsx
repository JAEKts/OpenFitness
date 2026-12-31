import { useState } from 'react';
import { View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { CheckRow, Header } from '@/components/ui';
import { getMeals, later } from '@/db/meals';
import { useQuery } from '@/state/database';
import { useWhere } from '@/state/log-food';
import { useLogTarget } from '@/state/log-target';

/** The title of the page to add food on: the meal it goes in, and the way to pick another one. */
export function MealTitle() {
  const { mealId, setMealId } = useLogTarget();
  const where = useWhere();
  const meals = useQuery(({ db }) => getMeals(db), []);
  const [isOpen, setOpen] = useState(false);
  const choose = (id: string) => {
    setMealId(id);
    setOpen(false);
  };

  return (
    <>
      <Header
        back
        title={`Add to ${where(meals.find(({ id }) => id === mealId))}`}
        titleHint="Picks another meal"
        onTitle={() => setOpen(true)}
      />
      <Sheet open={isOpen} onClose={() => setOpen(false)} title="Which meal does it go in?">
        <View accessibilityRole="radiogroup">
          {meals.map(({ id, name }) => (
            <CheckRow key={id} oneOf label={name} checked={id === mealId} onChange={() => choose(id)} />
          ))}
          <CheckRow
            oneOf
            label={later.name}
            detail="Log it now, and sort it into a meal later on Today."
            checked={mealId === later.id}
            onChange={() => choose(later.id)}
          />
        </View>
      </Sheet>
    </>
  );
}

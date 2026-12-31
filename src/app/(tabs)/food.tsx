import { FoodPage } from '@/components/food-page';
import { FoodShelves } from '@/components/food-shelves';
import { Button, Header, Txt } from '@/components/ui';
import { dayInText, today } from '@/lib/dates';
import { useLogTarget } from '@/state/log-target';

/** What you keep: recipes, your own foods and favorites. The plus is for logging, though a food here has one too. */
export default function Food() {
  const { day, isToday, openDay } = useLogTarget();
  return (
    <FoodPage header={<Header title="Food" />}>
      {!isToday && (
        <>
          <Txt quiet>What you add goes to {dayInText(day)}.</Txt>
          <Button look="plain" label="Go to today" onPress={() => openDay(today())} />
        </>
      )}
      <FoodShelves />
    </FoodPage>
  );
}

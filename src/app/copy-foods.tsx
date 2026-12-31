import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PickDay } from '@/components/pick-day';
import { Button, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { copyEntries, moveAll, putBack, removeEntry } from '@/db/diary';
import { getMeals, mealInText } from '@/db/meals';
import { dayInText, dayLabel, today } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { goBack } from '@/lib/go-back';
import { foodsText } from '@/lib/portions';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { say } from '@/state/toast';

/** Entries of the diary, with commas between their ids. They're copied, unless `move` says otherwise. */
type Params = { ids?: string; move?: 'yes' };

/** Asks which day and meal the foods go to that were picked on Today. */
export default function CopyFoods() {
  const { ids: joined, move } = useLocalSearchParams<Params>();
  const ids = joined?.split(',') ?? [];
  const { openDay } = useLogTarget();
  const save = useSave();
  const meals = useQuery(({ db }) => getMeals(db), []);
  const [day, setDay] = useState(today());
  const [mealId, setMealId] = useState('same');
  const [isPicking, setPicking] = useState(false);
  if (ids.length === 0) return <Redirect href="/" />;

  const foods = foodsText(ids.length);
  const verb = move ? 'Move' : 'Copy';

  function confirm() {
    const chosen = mealId === 'same' ? undefined : mealId;
    const undo = save(({ db, ref }) => {
      if (move) {
        const places = moveAll(db, ids, { day, mealId: chosen });
        return () => putBack(db, places);
      }
      const copies = copyEntries(db, ref, ids, day, chosen);
      return () => copies.forEach((id) => removeEntry(db, id));
    });
    buzz();
    const meal = meals.find(({ id }) => id === mealId);
    const where = [meal && mealInText(meal.name), dayInText(day)].filter(Boolean).join(', ');
    say(`${move ? 'Moved' : 'Copied'} ${foods} to ${where}`, () => save(undo));
    openDay(day);
    goBack();
  }

  return (
    <Page header={<Header back title={`${verb} ${foods}`} />}>
      <LinkRow label="To which day" detail={dayLabel(day)} onPress={() => setPicking(true)} />
      <Rule />
      <View style={styles.content}>
        <Txt kind="section" heading>
          Meal
        </Txt>
        <Choice
          options={[
            { value: 'same', label: 'Same as now' },
            ...meals.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          value={mealId}
          onChange={setMealId}
        />
        <Button label={verb} onPress={confirm} />
      </View>
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        title="To which day?"
        day={day}
        onChoose={(next) => {
          setDay(next);
          setPicking(false);
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingTop: 16 },
});

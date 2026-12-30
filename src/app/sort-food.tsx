import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Big, Button, Choice, Header, Page, Rule, Txt } from '@/components/ui';
import { getEntries, moveEntry } from '@/db/diary';
import { getMeals, later } from '@/db/meals';
import { clockTime, dayInText } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { amountText } from '@/lib/portions';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';

/** Gives food a meal that was logged without one. */
export default function SortFood() {
  const { day, isToday } = useLogTarget();
  const save = useSave();
  const { meals, entries } = useQuery(({ db }) => ({ meals: getMeals(db), entries: getEntries(db, day) }), [day]);
  // They stay on the page once they have a meal, so a slip is easy to put right.
  const [ids] = useState(() => entries.filter(({ mealId }) => mealId === later.id).map(({ id }) => id));
  const list = entries.filter(({ id }) => ids.includes(id));
  const left = list.filter(({ mealId }) => mealId === later.id).length;

  return (
    <Page header={<Header back title={isToday ? 'Sort into meals' : `Sort into meals, ${dayInText(day)}`} />}>
      <Txt quiet accessibilityLiveRegion="polite">
        {left === 0
          ? 'Everything has a meal.'
          : left === 1
            ? 'One food has no meal yet.'
            : `${left} foods have no meal yet.`}
      </Txt>
      {list.map(({ id, mealId, name, portion, quantity, amount, unit, kcal, loggedAt }) => (
        <View key={id}>
          <View style={styles.food}>
            <View style={styles.line}>
              <Txt kind="section" heading style={styles.grow}>
                {name}
              </Txt>
              <Big size={18} accessibilityLabel={kcal === null ? 'Calories unknown' : `${showNumber(kcal)} calories`}>
                {kcal === null ? '–' : showNumber(kcal)}
              </Big>
            </View>
            <Txt quiet>
              {amountText(portion, quantity, amount, unit)}, logged at {clockTime(loggedAt)}
            </Txt>
            <Choice
              options={meals.map((meal) => ({ value: meal.id, label: meal.name }))}
              value={mealId}
              onChange={(next) => save(({ db }) => moveEntry(db, id, next))}
            />
          </View>
          <Rule />
        </View>
      ))}
      <View style={styles.done}>
        <Button look={left === 0 ? 'filled' : 'outlined'} label="Done" onPress={goBack} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  food: { gap: 8, paddingVertical: 16 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  grow: { flex: 1 },
  done: { paddingTop: 20 },
});

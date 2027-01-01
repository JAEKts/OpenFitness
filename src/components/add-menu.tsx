import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { FoodRow } from '@/components/food-row';
import { MenuRow } from '@/components/menu-row';
import { Sheet } from '@/components/sheet';
import { TapShape } from '@/components/tap';
import { Icon, type IconName, Rule, SmallHeading, Txt } from '@/components/ui';
import { getWeighIn } from '@/db/body';
import { addEntry, getEntries, lastDayWithFood, removeEntry } from '@/db/diary';
import { type FoodResult, recentFoods, usualFoods } from '@/db/foods';
import { getMeals, mealAt, mealInText } from '@/db/meals';
import { getNote } from '@/db/notes';
import { getWeightUnit } from '@/db/profile';
import { currentWorkout } from '@/db/workouts';
import { dayInText } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { afterSheets, openPage } from '@/lib/open-page';
import { todayParts } from '@/lib/parts';
import { showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { useSettings } from '@/state/settings';
import { corner, useTheme } from '@/theme';

type Props = { open: boolean; onClose: () => void };

/** What the plus opens: the shortest way to everything you can log, without leaving the page. */
export function AddMenu({ open, onClose }: Props) {
  const { day } = useLogTarget();
  return (
    <Sheet open={open} onClose={onClose} title={`Add to ${dayInText(day)}`}>
      <Choices onClose={onClose} />
    </Sheet>
  );
}

/** Starts over each time the menu opens. */
function Choices({ onClose }: { onClose: () => void }) {
  const { day, isToday, setMealId } = useLogTarget();
  const save = useSave();
  const { height, fontScale } = useWindowDimensions();
  const atOnce = height / fontScale > 700 ? 4 : 3;

  const loaded = useQuery(
    ({ db }) => {
      const entries = getEntries(db, day);
      const meals = getMeals(db);
      // Food goes to the meal that fits the clock. On another day, that's the first one that's still empty.
      const now = mealAt(meals, new Date().getHours());
      const meal = isToday
        ? meals.find(({ id }) => id === now)!
        : (meals.find(({ id }) => !entries.some(({ mealId }) => mealId === id)) ?? meals.at(-1)!);
      const usual = usualFoods(db, day, meal.id, atOnce);
      const isThere = ({ id }: FoodResult) => entries.some(({ foodId }) => foodId === id);
      return {
        meal,
        foods:
          usual.length > 0
            ? usual
            : recentFoods(db)
                .filter((food) => !isThere(food))
                .slice(0, atOnce),
        weighIn: getWeighIn(db, day),
        unit: getWeightUnit(db),
        running: isToday ? currentWorkout(db) : null,
        note: getNote(db, day),
        canCopy: lastDayWithFood(db, day) !== null,
      };
    },
    [day],
  );
  // The foods stay where they are while you tap one after the other.
  const [{ meal, foods, weighIn, unit, running, note, canCopy }] = useState(loaded);
  const drinks = todayParts.shown(useSettings().todayParts).includes('water');
  /** The diary's entry for each food that was added here. */
  const [added, setAdded] = useState<Record<string, string>>({});

  /** Closes the menu first. Behind it, Android wouldn't open the keyboard for a page that needs it. */
  function go(open: () => void) {
    onClose();
    afterSheets(open);
  }
  function add({ id, usual }: FoodResult) {
    const entry = save(({ db, ref }) => addEntry(db, ref, day, meal.id, id, usual!));
    setAdded({ ...added, [id]: entry });
    buzz();
  }
  function takeOff({ id }: FoodResult) {
    save(({ db }) => removeEntry(db, added[id]!));
    const { [id]: _, ...others } = added;
    setAdded(others);
  }

  return (
    <>
      <View style={styles.tiles}>
        <Tile
          icon="search"
          label="Search foods"
          onPress={() => {
            setMealId(meal.id);
            go(() => openPage({ pathname: '/add-food', params: { typing: 'yes' } }));
          }}
        />
        <Tile
          icon="barcode-outline"
          label="Scan barcode"
          onPress={() => {
            setMealId(meal.id);
            go(() => openPage('/scan'));
          }}
        />
      </View>

      {foods.length > 0 && (
        <View>
          <SmallHeading>{`For ${mealInText(meal.name)}`}</SmallHeading>
          {foods.map((food, i) => (
            <View key={food.id}>
              {i > 0 && <Rule />}
              <FoodRow
                food={food}
                onPress={() => {
                  setMealId(meal.id);
                  go(() => openPage({ pathname: '/amount', params: { food: food.id } }));
                }}
                onAdd={() => add(food)}
                onTakeOff={added[food.id] === undefined ? undefined : () => takeOff(food)}
              />
            </View>
          ))}
        </View>
      )}

      <View>
        <Rule />
        <MenuRow
          icon="scale-outline"
          label="Body weight"
          detail={weighIn && showWeight(weighIn.value, weighIn.unit, unit)}
          onPress={() => go(() => openPage('/weigh-in'))}
        />
        <MenuRow
          icon="barbell-outline"
          label="Workout"
          detail={running && `${running.name}, in progress`}
          onPress={() =>
            go(() => {
              if (running) openPage({ pathname: '/workout/[id]', params: { id: running.id } });
              else if (isToday) router.navigate({ pathname: '/workouts', params: { view: 'start' } });
              else openPage({ pathname: '/past-workout', params: { day } });
            })
          }
        />
        {drinks && (
          <MenuRow
            icon="water-outline"
            label="Water"
            onPress={() => go(() => openPage({ pathname: '/water', params: { day } }))}
          />
        )}
        <MenuRow icon="create-outline" label="Note" detail={note} onPress={() => go(() => openPage('/note'))} />
        {canCopy && (
          <MenuRow
            icon="copy-outline"
            label="Copy from another day"
            onPress={() => go(() => openPage('/pick-foods'))}
          />
        )}
      </View>
    </>
  );
}

function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <TapShape
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      shape={[styles.tile, { backgroundColor: theme.tone, borderColor: theme.cardEdge }]}
      style={styles.inTile}>
      <Icon name={icon} size={28} color={theme.ink} />
      <Txt style={styles.tileLabel}>{label}</Txt>
    </TapShape>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: corner.button, borderWidth: 1 },
  inTile: { flexGrow: 1, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 8 },
  tileLabel: { fontWeight: '700', textAlign: 'center' },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { FoodRow } from '@/components/food-row';
import { Sheet } from '@/components/sheet';
import { type IconName, Rule, Txt } from '@/components/ui';
import { getWeighIn } from '@/db/body';
import { addEntry, getEntries, lastDayWithFood, removeEntry } from '@/db/diary';
import { type FoodResult, recentFoods, usualFoods } from '@/db/foods';
import { getMeals, later, mealAt, mealInText } from '@/db/meals';
import { getNote } from '@/db/notes';
import { getWeightUnit } from '@/db/profile';
import { currentWorkout } from '@/db/workouts';
import { dayInText } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { openPage } from '@/lib/open-page';
import { todayParts } from '@/lib/parts';
import { showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

type Props = { open: boolean; onClose: () => void };

/** What Today's plus opens: the shortest way to everything you can log, without leaving the page. */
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
      // By the clock today. On another day, it's most likely for a meal that's still empty.
      const likely = isToday
        ? mealAt(meals, new Date().getHours())
        : meals.find(({ id }) => !entries.some(({ mealId }) => mealId === id))?.id;
      const meal = meals.find(({ id }) => id === likely) ?? later;
      const usual = usualFoods(db, day, meal.id, atOnce);
      const isThere = ({ id }: FoodResult) => entries.some(({ foodId }) => foodId === id);
      return {
        ...(usual.length > 0
          ? { meal, foods: usual }
          : {
              meal: later,
              foods: recentFoods(db)
                .filter((food) => !isThere(food))
                .slice(0, atOnce),
            }),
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
    setTimeout(open, 150);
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
            setMealId(later.id);
            go(() => openPage({ pathname: '/add-food', params: { typing: 'yes' } }));
          }}
        />
        <Tile
          icon="barcode-outline"
          label="Scan barcode"
          onPress={() => {
            setMealId(later.id);
            go(() => openPage('/scan'));
          }}
        />
      </View>

      {foods.length > 0 && (
        <View>
          <Txt kind="small" quiet heading style={styles.heading}>
            {meal.id === later.id ? 'Had lately' : `Usual for ${mealInText(meal.name)}`}
          </Txt>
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
        <Line
          icon="scale-outline"
          label="Body weight"
          detail={weighIn && showWeight(weighIn.value, weighIn.unit, unit)}
          onPress={() => go(() => openPage('/weigh-in'))}
        />
        {isToday && (
          <Line
            icon="barbell-outline"
            label="Workout"
            detail={running && `${running.name}, in progress`}
            onPress={() =>
              go(() =>
                running
                  ? openPage({ pathname: '/workout/[id]', params: { id: running.id } })
                  : router.navigate({ pathname: '/workouts', params: { view: 'start' } }),
              )
            }
          />
        )}
        {drinks && (
          <Line
            icon="water-outline"
            label="Water"
            detail={null}
            onPress={() => go(() => openPage({ pathname: '/water', params: { day } }))}
          />
        )}
        <Line icon="create-outline" label="Note" detail={note} onPress={() => go(() => openPage('/note'))} />
        {canCopy && (
          <Line
            icon="copy-outline"
            label="Copy from another day"
            detail={null}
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { backgroundColor: theme.ink }, pressed && styles.pressed]}>
      <Ionicons name={icon} size={30} color={theme.ground} />
      <Txt style={[styles.tileLabel, { color: theme.ground }]}>{label}</Txt>
    </Pressable>
  );
}

type LineProps = { icon: IconName; label: string; detail: string | null; onPress: () => void };

function Line({ icon, label, detail, onPress }: LineProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <Ionicons name={icon} size={24} color={theme.ink} />
      <Txt style={styles.lineLabel}>{label}</Txt>
      <Txt quiet numberOfLines={1} style={styles.detail}>
        {detail}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 10,
    borderRadius: 12,
  },
  tileLabel: { fontWeight: '700', textAlign: 'center' },
  heading: { paddingTop: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 8 },
  lineLabel: { fontWeight: '600' },
  // On the right by its margin. With textAlign, Android cuts off the first letter of what it shortens.
  detail: { flexShrink: 1, marginLeft: 'auto' },
  pressed: { opacity: 0.6 },
});

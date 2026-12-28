import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoadedBar } from '@/components/loaded-bar';
import { NumberBox } from '@/components/number-box';
import { Big, Button, Choice, Header, IconButton, Page, Rule, Txt } from '@/components/ui';
import { addEntry, addTotals, changeEntry, getEntry, getMeals, lastAmount, removeEntry } from '@/db/diary';
import { type Food, getFood, scaleMacros } from '@/db/foods';
import { getNetCarbs } from '@/db/profile';
import { dayInText } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { stepQuantity } from '@/lib/portions';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { gutter, useTheme } from '@/theme';

/** How much of a food: for a new entry (`food`) or one already in the diary (`entry`). */
export default function Amount() {
  const params = useLocalSearchParams<{ food?: string; entry?: string }>();
  const target = useLogTarget();
  const save = useSave();
  const insets = useSafeAreaInsets();

  const loaded = useQuery(
    ({ db, ref }) => {
      const entry = params.entry ? getEntry(db, params.entry) : null;
      const food = getFood(db, ref, entry?.foodId ?? params.food ?? '');
      const last = entry ?? (food && lastAmount(db, food.id));
      const first = food?.portions[0];
      return {
        entry,
        food,
        meals: getMeals(db),
        net: getNetCarbs(db),
        // Start from this entry, or what you had last time, or one of the first portion size.
        start: last ?? { portionId: first?.id ?? null, quantity: first ? 1 : 100 },
      };
    },
    [params.entry, params.food],
  );
  // Keep what it opened with. Otherwise removing an entry would blank this page on its way out.
  const [{ entry, food, meals, net, start }] = useState(loaded);

  const [portionId, setPortionId] = useState(start.portionId);
  const [quantity, setQuantity] = useState<number | null>(start.quantity);
  const [mealId, setMealId] = useState(entry?.mealId ?? target.mealId);

  if (!food) {
    return (
      <Page header={<Header back title="Food not found" />}>
        <Txt>This food is no longer in your diary or the food list.</Txt>
      </Page>
    );
  }

  const perPortion = food.portions.find((portion) => portion.id === portionId)?.grams ?? 1;
  const grams = (quantity ?? 0) * perPortion;
  const macros = scaleMacros(food.per100, grams);
  const meal = meals.find(({ id }) => id === mealId)?.name.toLowerCase();
  const when = target.isToday ? '' : `, ${dayInText(target.day)}`;

  function choosePortion(id: string | null) {
    if (id === null) setQuantity(Math.round(grams) || 100);
    else if (portionId === null) setQuantity(1);
    setPortionId(id);
  }

  function confirm() {
    if (!quantity || !food) return;
    const amount = { portionId, quantity, grams };
    save(({ db, ref }) =>
      entry ? changeEntry(db, entry.id, mealId, amount) : addEntry(db, ref, target.day, mealId, food.id, amount),
    );
    goBack();
  }

  return (
    <Page scroll={false} header={<Header back title={entry ? 'Change amount' : 'How much?'} />}>
      {/* This part stays put, so the numbers and the button are in view while you pick a portion or type. */}
      <View style={styles.summary}>
        <Txt kind="section">{food.name}</Txt>
        <View style={styles.quantity}>
          <IconButton
            label="Less"
            icon="remove"
            onPress={() => setQuantity(stepQuantity(quantity ?? 1, false, portionId === null))}
          />
          <NumberBox
            label={portionId === null ? 'Grams' : 'Number of portions'}
            value={quantity}
            onChange={setQuantity}
            size={26}
            style={styles.quantityBox}
          />
          <IconButton
            label="More"
            icon="add"
            onPress={() => setQuantity(stepQuantity(quantity ?? 0, true, portionId === null))}
          />
          <View style={styles.energy}>
            <Big size={30}>{macros.kcal === null ? '–' : showNumber(macros.kcal)}</Big>
            <Txt quiet>kcal</Txt>
          </View>
        </View>
        <LoadedBar totals={addTotals([macros], net)} carbsName={net ? 'net carbs' : 'carbs'} height={60} />
        <Button label={entry ? 'Save changes' : `Add to ${meal}${when}`} disabled={!quantity} onPress={confirm} />
      </View>
      <Rule />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.options, { paddingBottom: insets.bottom + 32 }]}>
        <Portions food={food} chosen={portionId} onChoose={choosePortion} />
        <Txt kind="section" style={styles.heading}>
          Meal
        </Txt>
        <Choice
          options={meals.map(({ id, name }) => ({ value: id, label: name }))}
          value={mealId}
          onChange={setMealId}
        />
        {entry && (
          <View style={styles.remove}>
            <Button
              look="outlined"
              icon="trash-outline"
              label="Remove from diary"
              onPress={() => {
                save(({ db }) => removeEntry(db, entry.id));
                goBack();
              }}
            />
          </View>
        )}
      </ScrollView>
    </Page>
  );
}

function Portions({
  food,
  chosen,
  onChoose,
}: {
  food: Food;
  chosen: string | null;
  onChoose: (id: string | null) => void;
}) {
  const theme = useTheme();
  const rows = [
    ...food.portions.map(({ id, name, grams }) => ({ id, name, weight: `${showNumber(grams, 1)} g` })),
    { id: null, name: 'Weigh it in grams', weight: '' },
  ];
  return (
    <View accessibilityRole="radiogroup">
      <Txt kind="section" style={styles.heading}>
        Portion
      </Txt>
      {rows.map(({ id, name, weight }) => (
        <Pressable
          key={id ?? 'grams'}
          accessibilityRole="radio"
          accessibilityLabel={weight ? `${name}, ${weight}` : name}
          aria-checked={id === chosen}
          onPress={() => onChoose(id)}
          style={({ pressed }) => [styles.portion, pressed && styles.pressed]}>
          <Ionicons
            name={id === chosen ? 'radio-button-on' : 'radio-button-off'}
            size={22}
            color={id === chosen ? theme.ink : theme.quiet}
          />
          <Txt style={styles.grow}>{name}</Txt>
          <Txt quiet style={styles.number}>
            {weight}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { paddingHorizontal: gutter, paddingBottom: 16, gap: 12 },
  // The minus sign itself lines up with the text above, not the edge of its button.
  quantity: { flexDirection: 'row', alignItems: 'center', marginLeft: -12 },
  quantityBox: { width: 96, minHeight: 52, marginHorizontal: 2 },
  energy: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'flex-end', gap: 6 },
  options: { paddingHorizontal: gutter },
  heading: { paddingTop: 16, paddingBottom: 6 },
  portion: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingVertical: 6 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  remove: { marginTop: 28 },
  pressed: { opacity: 0.6 },
});

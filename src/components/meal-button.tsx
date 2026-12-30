import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { CheckRow, Txt } from '@/components/ui';
import { getMeals, later } from '@/db/meals';
import { dayInText } from '@/lib/dates';
import { useQuery } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { isLarge, useTheme, useZoom } from '@/theme';

/** The meal that the next food goes in, and the way to pick another one. */
export function MealButton() {
  const theme = useTheme();
  const isTall = isLarge(useZoom());
  const { day, isToday, mealId, setMealId } = useLogTarget();
  const meals = useQuery(({ db }) => getMeals(db), []);
  const [isOpen, setOpen] = useState(false);
  const name = mealId === later.id ? later.name : (meals.find(({ id }) => id === mealId)?.name ?? '');
  const label = isToday ? name : `${name}, ${dayInText(day)}`;
  const choose = (id: string) => {
    setMealId(id);
    setOpen(false);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Meal: ${label}`}
        accessibilityHint="Picks another one"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, !isTall && styles.beside, pressed && styles.pressed]}>
        <Txt numberOfLines={2} style={[styles.label, !isTall && styles.right]}>
          {label}
        </Txt>
        <Ionicons name="chevron-down" size={18} color={theme.ink} />
      </Pressable>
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

const styles = StyleSheet.create({
  // Next to the title, "No meal yet, yesterday" goes on two lines before it takes the title's room.
  button: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, flexShrink: 1 },
  beside: { maxWidth: '50%', paddingLeft: 8 },
  label: { flexShrink: 1, fontWeight: '600' },
  right: { textAlign: 'right' },
  pressed: { opacity: 0.6 },
});

import { Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import type { RichFood } from '@/db/nutrients';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { unbroken } from '@/lib/text';

/** A food with a lot of a nutrient, and how much of it one portion has. It opens with that portion. */
export function RichRow({ food, amount }: { food: RichFood; amount: string }) {
  const name = food.way === null ? food.name : `${food.name}, ${food.way}`;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openPage({ pathname: '/amount', params: { food: food.id, portion: String(food.grams) } })}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <View style={styles.grow}>
        <Txt>{name}</Txt>
        <Txt kind="small" quiet>
          {food.portion}, {unbroken(`${showNumber(food.kcal)} kcal`)}
        </Txt>
      </View>
      <Txt style={styles.number}>{amount}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

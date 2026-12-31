import { Pressable, StyleSheet, View } from 'react-native';

import { IconButton, Txt } from '@/components/ui';
import type { FoodResult } from '@/db/foods';
import { showNumber } from '@/lib/numbers';
import { useTheme } from '@/theme';

type Props = {
  food: FoodResult;
  /** Off where a heading says already that the calories are for 100 g. */
  showPer?: boolean;
  /** Says where its numbers are from. */
  showSource?: boolean;
  onPress: () => void;
  /** Logs it with one tap. */
  onAdd?: () => void;
  /** Where it's been added just now, this takes the place of the plus and takes the food off again. */
  onTakeOff?: () => void;
  onEdit?: () => void;
};

/** A line in a list of foods: tap it to pick how much, or the plus to log it as it is. */
export function FoodRow({ food, showPer = true, showSource, onPress, onAdd, onTakeOff, onEdit }: Props) {
  const theme = useTheme();
  const detail = [food.detail, showPer && food.per, showSource && food.source].filter(Boolean).join(', ');
  const kcal = food.kcal === null ? 'calories unknown' : `${showNumber(food.kcal)} calories`;
  const what = `${food.per} of ${food.name}`;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[food.name, detail, showPer ? kcal : `${kcal} in 100 g`].filter(Boolean).join(', ')}
        accessibilityHint={onAdd && 'Opens it, so you can change how much'}
        onPress={onPress}
        style={({ pressed }) => [styles.food, pressed && styles.pressed]}>
        <View style={styles.grow}>
          <Txt>{food.name}</Txt>
          {detail !== '' && (
            <Txt kind="small" quiet>
              {detail}
            </Txt>
          )}
        </View>
        <Txt style={styles.number}>{food.kcal === null ? '–' : showNumber(food.kcal)}</Txt>
      </Pressable>
      {(onTakeOff || onAdd) && (
        <IconButton
          label={onTakeOff ? `Added ${what}` : `Add ${what}`}
          accessibilityHint={onTakeOff && 'Takes it off again'}
          accessibilityLiveRegion={onTakeOff ? 'polite' : 'none'} // says so when the plus turns into a tick
          icon={onTakeOff ? 'checkmark-circle' : 'add'}
          color={onTakeOff && theme.green}
          onPress={onTakeOff ?? onAdd}
        />
      )}
      {onEdit && <IconButton label={`Change ${food.name}`} icon="create-outline" onPress={onEdit} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  food: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

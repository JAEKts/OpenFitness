import { StyleSheet, View } from 'react-native';

import { Tap } from '@/components/tap';
import { IconButton, Txt } from '@/components/ui';
import type { FoodResult } from '@/db/foods';
import { showNumber } from '@/lib/numbers';
import { unbroken } from '@/lib/text';
import { gutter, useTheme } from '@/theme';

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
};

/** A line in a list of foods: tap it to pick how much, or the plus to log it as it is. */
export function FoodRow({ food, showPer = true, showSource, onPress, onAdd, onTakeOff }: Props) {
  const theme = useTheme();
  const about = (per: string) => [food.detail, showPer && per, showSource && food.source].filter(Boolean).join(', ');
  const detail = about(food.per);
  const kcal = food.kcal === null ? 'calories unknown' : `${showNumber(food.kcal)} calories`;
  const what = `${food.per} of ${food.name}`;
  const hasButton = onTakeOff !== undefined || onAdd !== undefined;
  return (
    <View style={styles.row}>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={[food.name, detail, showPer ? kcal : `${kcal} in 100 g`].filter(Boolean).join(', ')}
        accessibilityHint={onAdd && 'Opens it, so you can change how much'}
        onPress={onPress}
        style={[styles.food, hasButton && styles.besidePlus]}>
        <View style={styles.grow}>
          <Txt>{food.name}</Txt>
          {detail !== '' && (
            <Txt kind="small" quiet>
              {about(food.per.length < 16 ? unbroken(food.per) : food.per)}
            </Txt>
          )}
        </View>
        <Txt style={styles.number}>{food.kcal === null ? '–' : showNumber(food.kcal)}</Txt>
      </Tap>
      {hasButton && (
        <IconButton
          label={onTakeOff ? `Added ${what}` : `Add ${what}`}
          accessibilityHint={onTakeOff && 'Takes it off again'}
          accessibilityLiveRegion={onTakeOff ? 'polite' : 'none'} // says so when the plus turns into a tick
          icon={onTakeOff ? 'checkmark-circle' : 'add'}
          color={onTakeOff && theme.green}
          onPress={onTakeOff ?? onAdd}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // All of it can be tapped, out to the edges of the block it's on.
  row: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -gutter },
  food: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: gutter,
  },
  // The number keeps its place next to the plus.
  besidePlus: { paddingRight: 4 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
});

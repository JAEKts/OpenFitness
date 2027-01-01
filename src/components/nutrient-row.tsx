import { StyleSheet, View } from 'react-native';

import { Tap, wide } from '@/components/tap';
import { Txt } from '@/components/ui';
import type { Nutrient, NutrientTotal } from '@/db/nutrients';
import { showNumber } from '@/lib/numbers';
import type { Need } from '@/lib/nutrient-needs';
import { useFits, useTheme } from '@/theme';

/** How the app writes the units. Labels say mcg where scientists write µg. */
export const shownUnits = { kcal: 'kcal', g: 'g', mg: 'mg', ug: 'mcg' };
const spokenUnits = { kcal: 'calories', g: 'grams', mg: 'milligrams', ug: 'micrograms' };
/** Small amounts need decimals, or 1.3 mg of a vitamin would look like nothing. */
const decimals = (value: number) => (value < 3 ? 2 : value < 30 ? 1 : 0);
const show = (value: number) => showNumber(value, decimals(value));
/** Compared the way they're shown, so that 38 g is never over a limit of 38 g. */
const rounded = (value: number) => Number(value.toFixed(decimals(value)));
export const spokenAmount = (value: number, unit: Nutrient['unit']) => `${show(value)} ${spokenUnits[unit]}`;
export const showNutrient = (value: number, unit: Nutrient['unit']) => `${show(value)} ${shownUnits[unit]}`;

/** How an amount stands against what someone needs: far enough, over the limit, or somewhere in between. */
export function standing({ amount }: NutrientTotal, need: Need | undefined): 'enough' | 'over' | 'under' | null {
  if (need?.max != null && rounded(amount) > rounded(need.max)) return 'over';
  if (need?.min != null) return rounded(amount) >= rounded(need.min) ? 'enough' : 'under';
  return null;
}

type Props = {
  nutrient: Nutrient;
  /** Undefined when none of the foods says how much it has. */
  total: NutrientTotal | undefined;
  need: Need | undefined;
  onPress?: () => void;
};

/** One nutrient against its target: a bar that fills up, or for a limit, one that shouldn't. */
export function NutrientRow({ nutrient, total, need, onPress }: Props) {
  const theme = useTheme();
  const { name, unit } = nutrient;
  const amount = total?.amount ?? 0;
  const target = need?.min ?? need?.max ?? null;
  const isLimit = need?.min == null && need?.max != null;
  const state = total ? standing(total, need) : null;
  const words = [
    total ? `${total.atLeast ? 'at least ' : ''}${show(amount)}` : 'unknown',
    target === null ? spokenUnits[unit] : `${isLimit ? 'with a limit of' : 'of'} ${show(target)} ${spokenUnits[unit]}`,
    state === 'over' ? 'over the limit' : state === 'enough' ? 'enough' : null,
  ].filter(Boolean);
  const share = target ? Math.min(1, amount / target) : 0;
  const colour = state === 'over' ? theme.problem : state === 'enough' ? theme.green : theme.ink;

  const label = `${name}, ${words.join(', ')}`;
  const has = total ? `${show(amount)}${total.atLeast ? '+' : ''}` : '–';
  const rest = `${target === null ? '' : isLimit ? `, up to ${show(target)}` : ` of ${show(target)}`} ${shownUnits[unit]}`;
  const isBeside = useFits(name, has + rest);
  const line = (
    <>
      <View style={isBeside ? styles.line : styles.lines}>
        <Txt style={isBeside && styles.name}>{name}</Txt>
        <Txt style={[styles.amount, state === 'over' && { color: theme.problem }]}>
          {has}
          <Txt quiet>{rest}</Txt>
        </Txt>
      </View>
      {target !== null && total && (
        <View style={[styles.track, { backgroundColor: theme.line }]}>
          <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: colour }]} />
        </View>
      )}
    </>
  );
  return onPress ? (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[wide, styles.row]}>
      {line}
    </Tap>
  ) : (
    <View accessible accessibilityLabel={label} style={styles.row}>
      {line}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, justifyContent: 'center', gap: 8, paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 16 },
  lines: { gap: 0 },
  name: { flex: 1 },
  amount: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
});

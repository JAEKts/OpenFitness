import { StyleSheet, Text, View } from 'react-native';

import { Barbell, type Plate } from '@/components/barbell';
import type { Totals } from '@/db/diary';
import { kcalPerGram } from '@/lib/macros';
import { showNumber } from '@/lib/numbers';
import { display, type Theme, useTheme } from '@/theme';

/** From the collar out, with the last one smaller, the same as on the app's icon. */
const macros = [
  { macro: 'protein', colour: 'red', size: 1 },
  { macro: 'carbs', colour: 'blue', size: 1 },
  { macro: 'fat', colour: 'yellow', size: 0.83 },
] as const;

const edgeOf = (theme: Theme, colour: string) => (colour === 'yellow' ? theme.yellowEdge : undefined);

/** Each macro as a plate. The more of the energy it brings, the thicker it is. Together they take up `room`. */
function platesFor(totals: Totals, theme: Theme, room = 1): Plate[] {
  const kcal = macros.map(({ macro }) => totals[macro].amount * kcalPerGram[macro]);
  const all = kcal.reduce((sum, one) => sum + one, 0);
  return macros.map(({ macro, colour, size }, i) => ({
    key: macro,
    colour: theme[colour],
    edge: edgeOf(theme, colour),
    size,
    share: all > 0 ? (kcal[i]! / all) * room : 0,
  }));
}

type Props = {
  totals: Totals;
  /** What carbs are called, "carbs" or "net carbs". */
  carbsName: string;
  height?: number;
};

/** What you ate, loaded on a barbell, with the grams of each plate below it. */
export function LoadedBar({ totals, carbsName, height = 56 }: Props) {
  const theme = useTheme();
  const name = (macro: string) => (macro === 'carbs' ? carbsName : macro);
  const grams = ({ amount, atLeast }: { amount: number; atLeast: boolean }) =>
    atLeast ? `${showNumber(Math.floor(amount))}+` : showNumber(amount, amount < 10 ? 1 : 0);
  const spoken = macros
    .map(({ macro }) => `${name(macro)} ${totals[macro].atLeast ? 'at least ' : ''}${grams(totals[macro])} grams`)
    .join(', ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} style={styles.loaded}>
      <Barbell plates={platesFor(totals, theme)} height={height} end={12} />
      <View style={styles.amounts}>
        {macros.map(({ macro, colour }) => (
          <View key={macro} style={styles.amount}>
            <Text numberOfLines={1} maxFontSizeMultiplier={mostZoom} style={[styles.grams, { color: theme.ink }]}>
              {grams(totals[macro])}
              <Text style={styles.unit}> g</Text>
            </Text>
            <View style={styles.name}>
              <View
                style={[
                  styles.key,
                  { backgroundColor: theme[colour], borderColor: edgeOf(theme, colour) ?? theme[colour] },
                ]}
              />
              <Text numberOfLines={1} maxFontSizeMultiplier={mostZoom} style={[styles.label, { color: theme.quiet }]}>
                {name(macro)}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * The same barbell against a target. It's full at the day's calories, and fills up from the collars as you eat.
 * Past the target, a line on each end marks where it was.
 */
export function TargetBar({ totals, target, height = 50 }: { totals: Totals; target: number; height?: number }) {
  const theme = useTheme();
  const eaten = totals.kcal.amount;
  const full = Math.max(eaten, target);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${Math.round((eaten / target) * 100)} percent of your calories`}>
      <Barbell
        plates={platesFor(totals, theme, eaten / full)}
        height={height}
        mark={eaten > target ? target / full : undefined}
      />
    </View>
  );
}

/** Three of them have to fit next to each other. */
const mostZoom = 1.3;

const styles = StyleSheet.create({
  loaded: { gap: 8 },
  amounts: { flexDirection: 'row' },
  amount: { flex: 1, alignItems: 'center' },
  grams: { fontFamily: display, fontSize: 21, lineHeight: 26, includeFontPadding: false },
  unit: { fontSize: 13 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { width: 11, height: 11, borderRadius: 3, borderWidth: 1 },
  label: { fontSize: 14, lineHeight: 19 },
});

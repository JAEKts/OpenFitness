import { StyleSheet, Text, View } from 'react-native';

import type { Totals } from '@/db/diary';
import { showNumber } from '@/lib/numbers';
import { display, gutter, onPlate, useTheme } from '@/theme';

const plates = [
  { macro: 'protein', name: 'protein', colour: 'red', lettering: onPlate.light, kcalPerGram: 4 },
  { macro: 'carbs', name: 'carbs', colour: 'blue', lettering: onPlate.light, kcalPerGram: 4 },
  { macro: 'fat', name: 'fat', colour: 'yellow', lettering: onPlate.dark, kcalPerGram: 9 },
] as const;

/**
 * What you ate, loaded on a barbell. Each plate is stamped with its grams, and the more of the
 * energy it brings, the thicker it is. Heavy plates go on first, so red sits nearest the collar.
 */
export function LoadedBar({ totals, height = 88 }: { totals: Totals; height?: number }) {
  const theme = useTheme();
  const loaded = plates.some(({ macro }) => totals[macro].amount > 0);
  const grams = ({ amount, atLeast }: { amount: number; atLeast: boolean }) =>
    showNumber(amount, amount < 10 ? 1 : 0) + (atLeast ? '+' : '');
  const spoken = plates
    .map(({ macro, name }) => `${name} ${totals[macro].atLeast ? 'at least ' : ''}${grams(totals[macro])} grams`)
    .join(', ');

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={loaded ? spoken : 'An empty bar'}
      style={[styles.bar, { height }]}>
      <View style={[styles.shaft, { backgroundColor: theme.steel }]} />
      <View style={[styles.sleeve, { backgroundColor: theme.steel }]} />
      <View style={[styles.collar, { backgroundColor: theme.steel, height: height * 0.42 }]} />
      {loaded &&
        plates.map(({ macro, name, colour, lettering, kcalPerGram }) => (
          <View
            key={macro}
            style={[
              styles.plate,
              { height, backgroundColor: theme[colour], flexGrow: totals[macro].amount * kcalPerGram },
            ]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.grams, { color: lettering }]}>
              {grams(totals[macro])}
              <Text style={styles.unit}> g</Text>
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.name, { color: lettering }]}>
              {name}
            </Text>
          </View>
        ))}
      <View style={loaded ? styles.sleeveEnd : styles.emptySleeve} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  // The thin part of the bar runs in from the edge of the screen.
  shaft: { position: 'absolute', left: -gutter, width: gutter + 4, height: 8 },
  sleeve: { position: 'absolute', left: 4, right: 0, height: 16, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  collar: { width: 10, borderRadius: 2 },
  plate: { flexBasis: 62, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  grams: { fontFamily: display, fontSize: 21, lineHeight: 26, includeFontPadding: false },
  unit: { fontSize: 13 },
  name: { fontSize: 13, lineHeight: 16, fontWeight: '600' },
  sleeveEnd: { width: 26 },
  emptySleeve: { flex: 1 },
});

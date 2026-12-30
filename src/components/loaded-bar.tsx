import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Totals } from '@/db/diary';
import { kcalPerGram } from '@/lib/macros';
import { showNumber } from '@/lib/numbers';
import { display, gutter, onPlate, useTheme } from '@/theme';

const plates = [
  { macro: 'protein', colour: 'red', lettering: onPlate.light },
  { macro: 'carbs', colour: 'blue', lettering: onPlate.light },
  { macro: 'fat', colour: 'yellow', lettering: onPlate.dark },
] as const;

type Props = {
  totals: Totals;
  /** What carbs are called, "carbs" or "net carbs". */
  carbsName: string;
  height?: number;
};

/**
 * What you ate, loaded on a barbell. Each plate is stamped with its grams, and the more of the
 * energy it brings, the thicker it is. Heavy plates go on first, so red sits nearest the collar.
 */
export function LoadedBar({ totals, carbsName, height = 88 }: Props) {
  const theme = useTheme();
  const loaded = plates.some(({ macro }) => totals[macro].amount > 0);
  const name = (macro: string) => (macro === 'carbs' ? carbsName : macro);
  const grams = ({ amount, atLeast }: { amount: number; atLeast: boolean }) =>
    atLeast ? `${showNumber(Math.floor(amount))}+` : showNumber(amount, amount < 10 ? 1 : 0);
  const spoken = plates
    .map(({ macro }) => `${name(macro)} ${totals[macro].atLeast ? 'at least ' : ''}${grams(totals[macro])} grams`)
    .join(', ');

  return (
    <Bar height={height} spoken={loaded ? spoken : 'An empty bar'}>
      {loaded &&
        plates.map(({ macro, colour, lettering }) => (
          <View
            key={macro}
            style={[
              styles.plate,
              { height, backgroundColor: theme[colour], flexGrow: totals[macro].amount * kcalPerGram[macro] },
              colour === 'yellow' && { borderWidth: 1, borderColor: theme.yellowEdge },
            ]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.grams, { color: lettering }]}>
              {grams(totals[macro])}
              <Text style={styles.unit}> g</Text>
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.name, { color: lettering }]}>
              {name(macro)}
            </Text>
          </View>
        ))}
      <View style={loaded ? styles.sleeveEnd : styles.emptySleeve} />
    </Bar>
  );
}

/**
 * The same barbell against a target: the end of the bar is the day's calories, and it fills up from
 * the collar as you eat. Past the target, a line marks where it was.
 */
export function TargetBar({ totals, target, height = 46 }: { totals: Totals; target: number; height?: number }) {
  const theme = useTheme();
  const eaten = totals.kcal.amount;
  const full = Math.max(eaten, target);
  const fromMacros = plates.reduce((sum, { macro }) => sum + totals[macro].amount * kcalPerGram[macro], 0);
  // The three don't add up to the calories exactly, so each gets its share of them.
  const share = (macro: (typeof plates)[number]['macro']) =>
    fromMacros > 0 ? ((totals[macro].amount * kcalPerGram[macro]) / fromMacros) * (eaten / full) : 0;

  return (
    <Bar height={height} spoken={`${Math.round((eaten / target) * 100)} percent of your calories`}>
      <View style={styles.track}>
        {plates.map(({ macro, colour }) => (
          <View key={macro} style={{ width: `${share(macro) * 100}%`, height, paddingRight: share(macro) > 0 ? 2 : 0 }}>
            <View
              style={[
                styles.fill,
                { backgroundColor: theme[colour] },
                colour === 'yellow' && share(macro) > 0 && { borderWidth: 1, borderColor: theme.yellowEdge },
              ]}
            />
          </View>
        ))}
        {eaten > target && (
          <View
            style={[
              styles.mark,
              { left: `${(target / full) * 100}%`, height: height + 12, backgroundColor: theme.ink },
            ]}
          />
        )}
      </View>
    </Bar>
  );
}

function Bar({ height, spoken, children }: { height: number; spoken: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} style={[styles.bar, { height }]}>
      <View style={[styles.shaft, { backgroundColor: theme.steel }]} />
      <View style={[styles.sleeve, { backgroundColor: theme.steel }]} />
      <View style={[styles.collar, { backgroundColor: theme.steel, height: Math.max(30, height * 0.42) }]} />
      {children}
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
  track: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1, borderRadius: 4 },
  mark: { position: 'absolute', width: 3, marginLeft: -1.5, borderRadius: 1.5 },
});

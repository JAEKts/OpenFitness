import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Barbell } from '@/components/barbell';
import { MacroRow } from '@/components/macro-row';
import { Big, Txt } from '@/components/ui';
import type { Totals } from '@/db/diary';
import type { Targets } from '@/db/targets';
import { type Grams, macroColour, macros } from '@/lib/macros';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { shades } from '@/lib/palette';
import { useSettings } from '@/state/settings';
import { gutter, useTheme } from '@/theme';

/** The day against its targets: calories, and a plate for each macro that fills up. Opens the targets. */
export function Goals({ totals, targets, net }: { totals: Totals; targets: Targets; net: boolean }) {
  const left = Math.round(targets.kcal) - Math.round(totals.kcal.amount);
  const { width, fontScale } = useWindowDimensions();
  // Side by side, this is about how much room the two numbers take with what's next to them.
  const isTight = 150 + 195 * fontScale > width - 2 * gutter;
  const eaten = `${showNumber(totals.kcal.amount)}${totals.kcal.atLeast ? ' or more' : ''} of ${showNumber(targets.kcal)} calories`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${eaten}, ${showNumber(Math.abs(left))} ${left >= 0 ? 'left' : 'over'}`}
      accessibilityHint="Opens your targets"
      onPress={() => openPage('/targets')}
      style={({ pressed }) => [styles.goals, pressed && styles.pressed]}>
      <View style={[styles.energy, isTight && styles.tightEnergy]}>
        <View style={[styles.eaten, isTight && styles.tightEaten]}>
          <Big size={44}>
            {showNumber(totals.kcal.amount)}
            {totals.kcal.atLeast && '+'}
          </Big>
          <Txt quiet>of {showNumber(targets.kcal)} kcal</Txt>
        </View>
        <View style={[styles.left, isTight && styles.tightLeft]}>
          <Big size={22}>{showNumber(Math.abs(left))}</Big>
          <Txt quiet>{left >= 0 ? 'left' : 'over'}</Txt>
        </View>
      </View>
      <GoalBar totals={totals} targets={targets} />
      <MacroRow totals={totals} targets={targets} net={net} />
    </Pressable>
  );
}

/**
 * The barbell from the app's icon, with a plate for protein, one for carbs and one for fat. Each fills up from the
 * bottom as you get to its goal, so with all three reached it looks just like the icon.
 */
export function GoalBar({ totals, targets }: { totals: Totals; targets: Grams }) {
  const theme = useTheme();
  const { highContrast } = useSettings();
  const { width } = useWindowDimensions();
  const plates = macros.map((macro) => {
    const colour = macroColour[macro];
    const filled = targets[macro] > 0 ? Math.min(1, totals[macro].amount / targets[macro]) : 0;
    const edge = highContrast && colour === 'yellow' ? theme.yellowEdge : undefined;
    return { key: macro, colour: theme[colour], shade: shades[colour], edge, filled };
  });
  return (
    // The numbers below it say the same.
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.bar}>
      <Barbell plates={plates} width={Math.min(Math.floor(width) - 2 * gutter, 440)} />
    </View>
  );
}

const styles = StyleSheet.create({
  goals: { gap: 12, paddingBottom: 8 },
  energy: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  eaten: { flex: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  left: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  // Each number with its words below it, on the same two lines on both sides.
  tightEnergy: { alignItems: 'flex-end' },
  tightEaten: { flexDirection: 'column', alignItems: 'flex-start' },
  tightLeft: { flexDirection: 'column', alignItems: 'flex-end', gap: 6 },
  bar: { alignItems: 'center' },
  pressed: { opacity: 0.6 },
});

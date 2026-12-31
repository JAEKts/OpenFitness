import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Barbell } from '@/components/barbell';
import { MacroRow } from '@/components/macro-row';
import { Big, Icon, Txt } from '@/components/ui';
import type { Totals } from '@/db/diary';
import type { Targets } from '@/db/targets';
import type { Day } from '@/lib/dates';
import { eaten, leftOf } from '@/lib/left';
import { type Grams, macroColour, macros } from '@/lib/macros';
import { openPage } from '@/lib/open-page';
import { shades } from '@/lib/palette';
import { useSettings } from '@/state/settings';
import { gutter, useTheme } from '@/theme';

type Props = { day: Day; totals: Totals; targets: Targets | null; net: boolean };

/**
 * What's left of the day, and a plate for each macro that fills up. Every number is here once: what you ate and your
 * targets are behind it. Without targets, it's what you ate.
 */
export function Goals({ day, totals, targets, net }: Props) {
  const theme = useTheme();
  const { kcal } = totals;
  const { number, word, spoken } = targets ? leftOf(targets.kcal, kcal) : eaten(kcal);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${spoken} calories ${word}`.trim()}
      accessibilityHint="Shows what you ate, and every nutrient"
      onPress={() => openPage({ pathname: '/nutrients', params: { day } })}
      style={({ pressed }) => [styles.goals, pressed && styles.pressed]}>
      <View style={styles.energy}>
        <Big size={52}>{number}</Big>
        <Txt kind="section" quiet style={styles.words}>
          kcal {word}
        </Txt>
        <Icon name="chevron-forward" size={22} color={theme.quiet} />
      </View>
      {targets && <GoalBar totals={totals} targets={targets} />}
      <MacroRow totals={totals} targets={targets ?? undefined} net={net} />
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
    <View aria-hidden style={styles.bar}>
      <Barbell plates={plates} width={Math.min(Math.floor(width) - 2 * gutter, 440)} />
    </View>
  );
}

const styles = StyleSheet.create({
  goals: { gap: 12, paddingBottom: 8 },
  energy: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  words: { flex: 1 },
  bar: { alignItems: 'center' },
  pressed: { opacity: 0.6 },
});

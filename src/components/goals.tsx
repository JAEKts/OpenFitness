import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { TapShape } from '@/components/tap';
import { Barbell } from '@/components/barbell';
import { MacroRow } from '@/components/macro-row';
import { Big, big, Icon, Txt } from '@/components/ui';
import type { Totals } from '@/db/diary';
import type { Targets } from '@/db/targets';
import type { Day } from '@/lib/dates';
import { useFilling } from '@/lib/filling';
import { eaten, leftOf } from '@/lib/left';
import { type Grams, macroColour, macros } from '@/lib/macros';
import { openPage } from '@/lib/open-page';
import { shades } from '@/lib/palette';
import { useSettings } from '@/state/settings';
import { corner, gutter, useTheme } from '@/theme';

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
    <TapShape
      accessibilityRole="button"
      accessibilityLabel={`${spoken} calories ${word}`.trim()}
      accessibilityHint="Shows what you ate, and every nutrient"
      onPress={() => openPage({ pathname: '/nutrients', params: { day } })}
      shape={styles.shape}
      style={styles.goals}>
      <View style={styles.energy}>
        <Big size={big.today}>{number}</Big>
        <Txt kind="strong" quiet style={styles.words}>
          kcal {word}
        </Txt>
        <Icon name="chevron-forward" size={20} color={theme.quiet} />
      </View>
      {targets && <GoalBar day={day} totals={totals} targets={targets} />}
      <MacroRow totals={totals} targets={targets ?? undefined} net={net} />
    </TapShape>
  );
}

/**
 * The barbell from the app's icon, with a plate for protein, one for carbs and one for fat. Each fills up from the
 * bottom as you get to its goal, so with all three reached it looks just like the icon. What you add, you see go up.
 */
export function GoalBar({ day = '', totals, targets }: { day?: Day; totals: Totals; targets: Grams }) {
  const theme = useTheme();
  const { highContrast } = useSettings();
  const { width } = useWindowDimensions();
  const levels = useFilling(
    macros.map((macro) => (targets[macro] > 0 ? Math.min(1, totals[macro].amount / targets[macro]) : 0)),
    day,
  );
  const plates = macros.map((macro, i) => {
    const colour = macroColour[macro];
    const edge = highContrast && colour === 'yellow' ? theme.yellowEdge : undefined;
    return { key: macro, colour: theme[colour], shade: shades[colour], edge, filled: levels[i] };
  });
  return (
    // The numbers below it say the same.
    <View aria-hidden style={styles.bar}>
      <Barbell plates={plates} width={Math.min(Math.floor(width) - 2 * gutter, 440)} />
    </View>
  );
}

const styles = StyleSheet.create({
  // A bit wider than the page's content, so a tap shows around it.
  shape: { borderRadius: corner.card, marginHorizontal: -8 },
  goals: { gap: 12, paddingHorizontal: 8, paddingBottom: 12 },
  energy: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  words: { flex: 1 },
  bar: { alignItems: 'center' },
});

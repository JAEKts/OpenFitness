import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Big, Txt } from '@/components/ui';
import type { Total, Totals } from '@/db/diary';
import { type Grams, macroColour, macroName, macros } from '@/lib/macros';
import { showNumber } from '@/lib/numbers';
import { gutter, useTheme } from '@/theme';

type Props = {
  totals: Totals;
  /** What to compare them with, if there's anything. */
  targets?: Grams;
  net: boolean;
};

/** Protein, carbs and fat next to each other, each with the color of its plate. */
export function MacroRow({ totals, targets, net }: Props) {
  return (
    <View style={styles.row}>
      {macros.map((macro) => (
        <Amount
          key={macro}
          name={macroName(macro, net)}
          colour={macroColour[macro]}
          total={totals[macro]}
          target={targets?.[macro]}
        />
      ))}
    </View>
  );
}

type AmountProps = { name: string; colour: 'red' | 'blue' | 'yellow'; total: Total; target: number | undefined };

function Amount({ name, colour, total, target }: AmountProps) {
  const theme = useTheme();
  // On a narrow phone or with large text, the goal doesn't fit next to the amount.
  const { width, fontScale } = useWindowDimensions();
  const isTall = (width - 2 * gutter - 2 * between) / 3 < 98 * fontScale;
  const { amount, atLeast } = total;
  const grams = atLeast ? showNumber(Math.floor(amount)) : showNumber(amount, amount < 10 && !target ? 1 : 0);
  const left = Math.round(target ?? 0) - Math.round(amount);
  const status = left > 0 ? `${showNumber(left)} g left` : left === 0 ? 'Reached' : `${showNumber(-left)} g over`;
  const goal = target === undefined ? null : `${showNumber(target)} g`;
  const spoken = `${atLeast ? 'at least ' : ''}${grams}${goal === null ? ' grams' : ` of ${showNumber(target!)} grams, ${status}`}`;
  return (
    <View accessible accessibilityLabel={`${name}, ${spoken}`} style={styles.amount}>
      <View style={styles.name}>
        <View
          style={[
            styles.key,
            { backgroundColor: theme[colour], borderColor: colour === 'yellow' ? theme.yellowEdge : theme[colour] },
          ]}
        />
        <Txt numberOfLines={1} adjustsFontSizeToFit style={styles.label}>
          {name}
        </Txt>
      </View>
      <Txt quiet kind="small" numberOfLines={1} adjustsFontSizeToFit>
        <Big size={22}>
          {grams}
          {atLeast && '+'}
        </Big>
        {goal === null ? ' g' : !isTall && ` / ${goal}`}
      </Txt>
      {goal !== null && (
        <>
          {isTall && (
            <Txt quiet kind="small" numberOfLines={1} adjustsFontSizeToFit>
              of {goal}
            </Txt>
          )}
          <Txt quiet kind="small" numberOfLines={1} adjustsFontSizeToFit>
            {status}
          </Txt>
        </>
      )}
    </View>
  );
}

const between = 10;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: between },
  amount: { flex: 1 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { width: 12, height: 12, borderRadius: 3, borderWidth: 1 },
  label: { flexShrink: 1, fontWeight: '700' },
});

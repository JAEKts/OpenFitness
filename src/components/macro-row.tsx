import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Big, Txt } from '@/components/ui';
import type { Totals } from '@/db/diary';
import { eaten, leftOf, type Words } from '@/lib/left';
import { type Grams, macroColour, macroName, macros } from '@/lib/macros';
import { gutter, mostBigZoom, useTheme } from '@/theme';

type Props = {
  totals: Totals;
  /** With these, it's what's left of them. */
  targets?: Grams;
  net: boolean;
};

/** Protein, carbs and fat next to each other, each with the color of its plate. */
export function MacroRow({ totals, targets, net }: Props) {
  const all = macros.map((macro) => ({
    name: macroName(macro, net),
    colour: macroColour[macro],
    grams: targets ? leftOf(targets[macro], totals[macro]) : eaten(totals[macro], totals[macro].amount < 10 ? 1 : 0),
  }));
  const big = targets ? 18 : 22;

  // On a narrow phone or with large text, one that doesn't fit makes all three smaller, so they stay alike.
  const { width, fontScale } = useWindowDimensions();
  const room = (Math.min(width, 600) - 2 * gutter - 2 * between) / 3;
  const nameSize = Math.min(16, (room - 18) / fontScale / Math.max(...all.map(({ name }) => name.length / 2)));
  const widths = all.map(
    ({ grams }) =>
      grams.number.length * digit * big * Math.min(fontScale, mostBigZoom) + unit[grams.word] * 14 * fontScale,
  );
  const fit = Math.min(1, room / Math.max(...widths));

  return (
    <View style={styles.row}>
      {all.map((macro) => (
        <Amount key={macro.name} {...macro} nameSize={nameSize} bigSize={big * fit} unitSize={14 * fit} />
      ))}
    </View>
  );
}

/** How wide a digit is, and what comes behind the number, in text of size 1. */
const digit = 0.667;
const unit = { '': 0.85, left: 2.55, over: 3 };

type AmountProps = {
  name: string;
  colour: 'red' | 'blue' | 'yellow';
  grams: Words;
  nameSize: number;
  bigSize: number;
  unitSize: number;
};

function Amount({ name, colour, grams: { number, word, spoken }, nameSize, bigSize, unitSize }: AmountProps) {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel={`${name}, ${spoken} grams ${word}`.trim()} style={styles.amount}>
      <View style={styles.name}>
        <View
          style={[
            styles.key,
            { backgroundColor: theme[colour], borderColor: colour === 'yellow' ? theme.yellowEdge : theme[colour] },
          ]}
        />
        <Txt numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { fontSize: nameSize }]}>
          {name}
        </Txt>
      </View>
      <Txt quiet kind="small" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: unitSize }}>
        <Big size={bigSize}>{number}</Big>
        {` g ${word}`.trimEnd()}
      </Txt>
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

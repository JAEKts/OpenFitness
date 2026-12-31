import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Barbell } from '@/components/barbell';
import { Txt } from '@/components/ui';
import { showNumber } from '@/lib/numbers';
import { shades } from '@/lib/palette';
import { gymPlates, listPlates, platesFor } from '@/lib/plates';
import { platesOf } from '@/lib/settings';
import type { WeightUnit } from '@/lib/units';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

type Props = { weight: number; bar: number; unit: WeightUnit };

/** What goes on each side, in words: "Each side: 45, 25 and 5". */
export function usePlates({ weight, bar, unit }: Props): { side: number[]; text: string } | null {
  const have = platesOf(useSettings(), unit);
  const found = platesFor(weight, bar, have);
  if (!found) return null;
  const { side, short } = found;
  const missing = short > 0 ? `, ${showNumber(short, 2)} ${unit} short` : '';
  return { side, text: side.length === 0 ? `Just the bar${missing}` : `Each side: ${listPlates(side)}${missing}` };
}

/** The same, for right under a set. */
export function PlateLine(props: Props) {
  const plates = usePlates(props);
  return (
    plates && (
      <Txt kind="small" quiet style={styles.line}>
        {plates.text}
      </Txt>
    )
  );
}

/** Competition plates have a colour for each weight, and most rubber ones go along with it. */
const colours: Record<WeightUnit, Record<number, 'red' | 'blue' | 'yellow' | 'green'>> = {
  kg: { 25: 'red', 20: 'blue', 15: 'yellow', 10: 'green' },
  lb: { 55: 'red', 45: 'blue', 35: 'yellow', 25: 'green' },
};

/** The bar with its plates on both ends, each as high as it's heavy. */
export function PlatePicture(props: Props) {
  const theme = useTheme();
  const { highContrast } = useSettings();
  const plates = usePlates(props);
  const [room, setRoom] = useState(0);
  if (!plates) return null;
  const heaviest = Math.max(...gymPlates[props.unit]);
  return (
    <View style={styles.all} onLayout={({ nativeEvent }) => setRoom(Math.floor(nativeEvent.layout.width))}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Barbell
          width={room}
          plates={plates.side.map((plate, i) => {
            const colour = colours[props.unit][plate];
            return {
              key: String(i),
              colour: colour ? theme[colour] : theme.quiet,
              shade: colour && shades[colour],
              edge: highContrast && colour === 'yellow' ? theme.yellowEdge : undefined,
              size: Math.min(1, 0.37 + 0.63 * Math.sqrt(plate / heaviest)),
              label: String(plate),
              lettering: colour === 'yellow' ? theme.onYellow : colour ? theme.onPlate : theme.ground,
            };
          })}
        />
      </View>
      <Txt>{plates.text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { textAlign: 'right', paddingBottom: 6 },
  all: { gap: 8 },
});

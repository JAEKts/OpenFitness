import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { TargetBar } from '@/components/loaded-bar';
import { Big, Txt } from '@/components/ui';
import type { Total, Totals } from '@/db/diary';
import type { Targets } from '@/db/targets';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { gutter, useTheme } from '@/theme';

const plus = (total: Total) => (total.atLeast ? '+' : '');

/** The day against its targets: calories along the bar, then a plate for each macro. Opens the targets. */
export function Goals({ totals, targets, carbsName }: { totals: Totals; targets: Targets; carbsName: string }) {
  const left = Math.round(targets.kcal) - Math.round(totals.kcal.amount);
  const { width, fontScale } = useWindowDimensions();
  // Side by side, this is about how much room the two numbers take with what's next to them.
  const isTight = 130 + 186 * fontScale > width - 2 * gutter;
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
            {plus(totals.kcal)}
          </Big>
          <Txt quiet>of {showNumber(targets.kcal)} kcal</Txt>
        </View>
        <View style={[styles.left, isTight && styles.tightLeft]}>
          <Big size={22}>{showNumber(Math.abs(left))}</Big>
          <Txt quiet>{left >= 0 ? 'left' : 'over'}</Txt>
        </View>
      </View>
      <TargetBar totals={totals} target={targets.kcal} />
      <View style={styles.plates}>
        <Plate name="Protein" colour="red" total={totals.protein} target={targets.protein} />
        <Plate
          name={carbsName === 'carbs' ? 'Carbs' : 'Net carbs'}
          colour="blue"
          total={totals.carbs}
          target={targets.carbs}
        />
        <Plate name="Fat" colour="yellow" total={totals.fat} target={targets.fat} />
      </View>
    </Pressable>
  );
}

const rim = 13;
const mostSize = 116;
const between = 12;
const mostZoom = 1.15;

type PlateProps = { name: string; colour: 'red' | 'blue' | 'yellow'; total: Total; target: number };

/** A plate seen from the front. Its rim fills up clockwise until you reach the goal. */
function Plate({ name, colour, total, target }: PlateProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  // The three reach from one side of the page to the other. Drawings are cut off after the last whole point.
  const size = Math.min(Math.floor((width - 2 * gutter - 2 * between) / 3), mostSize);
  const radius = (size - rim) / 2 - 1; // with some room around it, or its edges look cut off
  const around = 2 * Math.PI * radius;
  const filled = target > 0 ? Math.min(1, total.amount / target) : 0;
  const left = Math.round(target) - Math.round(total.amount);
  const status = left > 0 ? `${showNumber(left)} g left` : left === 0 ? 'Reached' : `${showNumber(-left)} g over`;
  return (
    <View
      accessible
      accessibilityLabel={`${name}, ${showNumber(total.amount)} of ${showNumber(target)} grams, ${status}`}
      style={styles.plate}>
      <View style={[styles.disc, { width: size, height: size }]}>
        <Svg width={size} height={size} style={styles.ring}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={theme[colour]}
            strokeWidth={rim}
            strokeOpacity={0.2}
          />
          {filled > 0 &&
            [
              ...(colour === 'yellow' ? [{ stroke: theme.yellowEdge, width: rim }] : []),
              { stroke: theme[colour], width: colour === 'yellow' ? rim - 2 : rim },
            ].map(({ stroke, width }) => (
              <Circle
                key={stroke + width}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={[around * filled, around]}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            ))}
        </Svg>
        <Big size={Math.min(22, size * 0.22)} maxFontSizeMultiplier={mostZoom}>
          {showNumber(total.amount)}
          {plus(total)}
        </Big>
        <Txt kind="small" quiet maxFontSizeMultiplier={mostZoom} style={{ fontSize: Math.min(14, size * 0.14) }}>
          / {showNumber(target)} g
        </Txt>
      </View>
      <Txt numberOfLines={1} adjustsFontSizeToFit style={styles.name}>
        {name}
      </Txt>
      <Txt kind="small" quiet numberOfLines={1} adjustsFontSizeToFit style={styles.status}>
        {status}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  goals: { gap: 10, paddingBottom: 8 },
  energy: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  eaten: { flex: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  left: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  // Each number with its words below it, on the same two lines on both sides.
  tightEnergy: { alignItems: 'flex-end' },
  tightEaten: { flexDirection: 'column', alignItems: 'flex-start' },
  tightLeft: { flexDirection: 'column', alignItems: 'flex-end', gap: 6 },
  plates: { flexDirection: 'row', gap: between, paddingTop: 10 },
  plate: { alignItems: 'center', flex: 1 },
  disc: { alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  ring: { position: 'absolute' },
  name: { fontWeight: '700', textAlign: 'center' },
  status: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
});

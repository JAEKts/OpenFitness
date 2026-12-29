import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { TargetBar } from '@/components/loaded-bar';
import { Big, Txt } from '@/components/ui';
import type { Total, Totals } from '@/db/diary';
import type { Targets } from '@/db/targets';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { useTheme } from '@/theme';

const plus = (total: Total) => (total.atLeast ? '+' : '');

/** The day against its targets: calories along the bar, then a plate for each macro. Opens the targets. */
export function Goals({ totals, targets, carbsName }: { totals: Totals; targets: Targets; carbsName: string }) {
  const left = Math.round(targets.kcal) - Math.round(totals.kcal.amount);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens your targets"
      onPress={() => openPage('/targets')}
      style={({ pressed }) => [styles.goals, pressed && styles.pressed]}>
      <View style={styles.energy}>
        <View style={styles.eaten}>
          <Big size={44}>
            {showNumber(totals.kcal.amount)}
            {plus(totals.kcal)}
          </Big>
          <Txt quiet>of {showNumber(targets.kcal)} kcal</Txt>
        </View>
        <View style={styles.left}>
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

const size = 100;
const rim = 13;
const radius = (size - rim) / 2;
const around = 2 * Math.PI * radius;

type PlateProps = { name: string; colour: 'red' | 'blue' | 'yellow'; total: Total; target: number };

/** A plate seen from the front. Its rim fills up clockwise until you reach the goal. */
function Plate({ name, colour, total, target }: PlateProps) {
  const theme = useTheme();
  const filled = target > 0 ? Math.min(1, total.amount / target) : 0;
  const left = Math.round(target) - Math.round(total.amount);
  const status = left > 0 ? `${showNumber(left)} g left` : left === 0 ? 'Reached' : `${showNumber(-left)} g over`;
  return (
    <View
      accessible
      accessibilityLabel={`${name}, ${showNumber(total.amount)} of ${showNumber(target)} grams, ${status}`}
      style={styles.plate}>
      <View style={styles.disc}>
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
          {filled > 0 && (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={theme[colour]}
              strokeWidth={rim}
              strokeDasharray={[around * filled, around]}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )}
        </Svg>
        <Big size={22} maxFontSizeMultiplier={1.1}>
          {showNumber(total.amount)}
          {plus(total)}
        </Big>
        <Txt kind="small" quiet maxFontSizeMultiplier={1.1}>
          / {showNumber(target)} g
        </Txt>
      </View>
      <Txt style={styles.name}>{name}</Txt>
      <Txt kind="small" quiet>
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
  plates: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 },
  plate: { alignItems: 'center', flex: 1 },
  disc: { width: size, height: size, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  ring: { position: 'absolute' },
  name: { fontWeight: '700' },
  pressed: { opacity: 0.6 },
});

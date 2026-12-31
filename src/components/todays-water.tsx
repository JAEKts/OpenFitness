import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { actionWidth } from '@/components/section-head';
import { Rule, Txt } from '@/components/ui';
import { getAbout, getWeightUnit } from '@/db/profile';
import { addWater, removeWater, waterOn } from '@/db/water';
import type { Day } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { openPage } from '@/lib/open-page';
import { glassOf, goalOf, showWater } from '@/lib/water';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { say } from '@/state/toast';
import { useTheme } from '@/theme';

/** How much you drank against your goal. The plus adds a glass. */
export function TodaysWater({ day }: { day: Day }) {
  const theme = useTheme();
  const save = useSave();
  const settings = useSettings();
  const { ml, unit, sex } = useQuery(
    ({ db }) => ({ ml: waterOn(db, day), unit: getWeightUnit(db), sex: getAbout(db, day).sex }),
    [day],
  );
  const goal = goalOf(settings, sex);
  const glass = glassOf(settings, unit);
  const amount = `${showWater(ml, unit).replace(/ .*/, '')} of ${showWater(goal, unit)}`;

  function add() {
    const id = save(({ db }) => addWater(db, day, glass));
    buzz();
    say(`Added ${showWater(glass, unit)} of water`, () => save(({ db }) => removeWater(db, id)));
  }

  return (
    <>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Water, ${amount}`}
          onPress={() => openPage({ pathname: '/water', params: { day } })}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
          <View style={styles.line}>
            <Txt kind="section" style={styles.name}>
              Water
            </Txt>
            <Txt quiet style={styles.amount}>
              {amount}
            </Txt>
          </View>
          <View style={[styles.track, { backgroundColor: theme.line }]}>
            <View
              style={[
                styles.fill,
                { width: `${Math.min(1, ml / goal) * 100}%`, backgroundColor: ml >= goal ? theme.green : theme.ink },
              ]}
            />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add ${showWater(glass, unit)} of water`}
          hitSlop={{ left: 12, right: 12 }}
          onPress={add}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Ionicons name="add" size={24} color={theme.ink} />
        </Pressable>
      </View>
      <Rule />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  main: { flex: 1, minHeight: 56, justifyContent: 'center', gap: 6 },
  line: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 12 },
  name: { flexGrow: 1 },
  amount: { fontVariant: ['tabular-nums'], marginLeft: 'auto' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  action: { width: actionWidth, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});

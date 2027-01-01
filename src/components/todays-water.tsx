import { StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { Tap } from '@/components/tap';
import { Big, big, IconButton, Txt } from '@/components/ui';
import { getAbout, getWeightUnit } from '@/db/profile';
import { addWater, removeWater, waterOn } from '@/db/water';
import type { Day } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { openPage } from '@/lib/open-page';
import { glassOf, goalOf, showWater } from '@/lib/water';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { say } from '@/state/toast';
import { gutter } from '@/theme';

/** How much you drank against your goal. The plus adds a glass. */
export function TodaysWater({ day }: { day: Day }) {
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
    <Rows>
      <View style={styles.row}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel={`Water, ${amount}`}
          onPress={() => openPage({ pathname: '/water', params: { day } })}
          style={styles.main}>
          <Big size={big.line}>Water</Big>
          <Txt kind="small" quiet>
            {amount}
          </Txt>
        </Tap>
        <IconButton label={`Add ${showWater(glass, unit)} of water`} icon="add" onPress={add} />
      </View>
    </Rows>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -gutter, marginRight: -12 },
  main: { flex: 1, minHeight: 64, justifyContent: 'center', paddingVertical: 8, paddingLeft: gutter },
});

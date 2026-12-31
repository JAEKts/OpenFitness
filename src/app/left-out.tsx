import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button, CheckRow, Header, Page, Rule, Txt } from '@/components/ui';
import { keepDay, type LoggedDay, loggedDays } from '@/db/logged-days';
import { dayInText, dayLabel } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { useListQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';

/** The days that don't count towards your burn, because something is probably missing or mistyped. */
export default function LeftOut() {
  const { openDay } = useLogTarget();
  const save = useSave();
  const odd = useListQuery(({ db }) => loggedDays(db).filter(({ isOdd }) => isOdd), []);
  const latest = [...odd].reverse();
  const open = ({ day }: LoggedDay) => {
    openDay(day);
    router.dismissTo('/');
  };

  return (
    <Page header={<Header back title="Days left out" />}>
      <Txt>
        Every day you log counts towards your burn, except days that are more than 30% above or below what you usually
        eat. Most likely a meal is missing there, or an amount is off.
      </Txt>
      {latest.length === 0 ? (
        <Txt quiet style={styles.none}>
          Right now that’s none of your days.
        </Txt>
      ) : (
        <Txt quiet style={styles.none}>
          Open a day to fix it. If it’s right the way it is, let it count.
        </Txt>
      )}
      {latest.map((day) => (
        <View key={day.day}>
          <View style={styles.day}>
            <Txt kind="section" heading>
              {dayLabel(day.day)}
            </Txt>
            <Txt quiet>{describe(day)}</Txt>
            <View style={styles.actions}>
              <CheckRow
                label="Let it count"
                spoken={`Let it count, ${dayInText(day.day)}`}
                checked={day.isKept}
                onChange={(keep) => save(({ db }) => keepDay(db, day.day, keep))}
              />
              <Button
                look="plain"
                label="Open this day"
                accessibilityLabel={`Open this day, ${dayInText(day.day)}`}
                onPress={() => open(day)}
              />
            </View>
          </View>
          <Rule />
        </View>
      ))}
    </Page>
  );
}

const describe = ({ kcal, usual }: LoggedDay) =>
  `${showNumber(kcal)} kcal. Around then you usually had ${showNumber(usual!)}.`;

const styles = StyleSheet.create({
  none: { paddingTop: 12, paddingBottom: 8 },
  day: { gap: 2, paddingVertical: 14 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 16,
  },
});

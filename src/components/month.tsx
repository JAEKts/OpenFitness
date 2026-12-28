import { getCalendars } from 'expo-localization';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Big, IconButton, Txt } from '@/components/ui';
import { addMonths, type Day, dayLabel, type Month as MonthOf, monthLabel, today, toMonth, weeksOf } from '@/lib/dates';
import { onPlate, useTheme } from '@/theme';

type Props = {
  month: MonthOf;
  onChangeMonth: (month: MonthOf) => void;
  /** Days with a workout, shown in green like a ticked set. */
  done: Set<Day>;
  chosen: Day | null;
  onChoose: (day: Day | null) => void;
};

// Phones count weekdays from 1 for Sunday.
const firstWeekday = ((getCalendars()[0]?.firstWeekday ?? 1) - 1) % 7;
// 1 January 2023 was a Sunday.
const weekdays = Array.from({ length: 7 }, (_, i) =>
  new Date(2023, 0, 1 + firstWeekday + i, 12).toLocaleDateString(undefined, { weekday: 'narrow' }),
);

/** One month as a calendar, with the days you trained filled in. */
export function Month({ month, onChangeMonth, done, chosen, onChoose }: Props) {
  const theme = useTheme();
  const isThisMonth = month >= toMonth(today());
  return (
    <View>
      <View style={styles.head}>
        <Big size={20} accessibilityRole="header" style={styles.title}>
          {monthLabel(month)}
        </Big>
        <IconButton label="Month before" icon="chevron-back" onPress={() => onChangeMonth(addMonths(month, -1))} />
        <View style={isThisMonth && styles.hidden}>
          <IconButton
            label="Month after"
            icon="chevron-forward"
            disabled={isThisMonth}
            onPress={() => onChangeMonth(addMonths(month, 1))}
          />
        </View>
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" aria-hidden>
        {weekdays.map((name, i) => (
          <Txt key={i} kind="small" quiet style={styles.weekday}>
            {name}
          </Txt>
        ))}
      </View>
      {weeksOf(month, firstWeekday).map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((day, j) => {
            if (day === null) return <View key={j} style={styles.cell} />;
            const trained = done.has(day);
            return (
              <Pressable
                key={j}
                accessibilityRole={trained ? 'button' : 'text'}
                accessibilityLabel={trained ? `${dayLabel(day)}, workout` : dayLabel(day)}
                aria-selected={day === chosen}
                disabled={!trained}
                onPress={() => onChoose(day === chosen ? null : day)}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    trained && { backgroundColor: theme.green },
                    day === today() && !trained && { borderColor: theme.quiet },
                    day === chosen && { borderColor: theme.ink },
                  ]}>
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={[styles.date, { color: trained ? onPlate.light : theme.ink }, trained && styles.trained]}>
                    {Number(day.slice(8))}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
  hidden: { opacity: 0 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  date: { fontSize: 15, fontVariant: ['tabular-nums'] },
  trained: { fontWeight: '700' },
});

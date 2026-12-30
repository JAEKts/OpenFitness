import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Big, IconButton, Txt } from '@/components/ui';
import { addMonths, type Day, dayLabel, type Month as MonthOf, monthLabel, today, toMonth, weeksOf } from '@/lib/dates';
import { firstWeekday } from '@/lib/weekdays';
import { onPlate, useTheme } from '@/theme';

type Props = {
  month: MonthOf;
  onChangeMonth: (month: MonthOf) => void;
  /** Days that are filled in green, like a ticked set. */
  done: Set<Day>;
  /** What makes a day green, for screen readers: "workout". */
  doneMeans: string;
  /** Without this, only the green days can be picked. */
  canChoose?: (day: Day) => boolean;
  chosen: Day | null;
  onChoose: (day: Day | null) => void;
};

// 1 January 2023 was a Sunday.
const weekdays = Array.from({ length: 7 }, (_, i) =>
  new Date(2023, 0, 1 + firstWeekday + i, 12).toLocaleDateString(undefined, { weekday: 'narrow' }),
);

/** One month as a calendar, to see what you did on which days and to pick one. */
export function Month({ month, onChangeMonth, done, doneMeans, canChoose, chosen, onChoose }: Props) {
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
            const isDone = done.has(day);
            const isOpen = canChoose ? canChoose(day) : isDone;
            return (
              <Pressable
                key={j}
                accessibilityRole={isOpen ? 'button' : 'text'}
                accessibilityLabel={isDone ? `${dayLabel(day)}, ${doneMeans}` : dayLabel(day)}
                aria-selected={day === chosen}
                disabled={!isOpen}
                onPress={() => onChoose(day === chosen ? null : day)}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    isDone && { backgroundColor: theme.green },
                    day === today() && !isDone && { borderColor: theme.quiet },
                    day === chosen && { borderColor: theme.ink },
                  ]}>
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                      styles.date,
                      { color: isDone ? onPlate.light : canChoose && !isOpen ? theme.quiet : theme.ink },
                      isDone && styles.done,
                    ]}>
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
  cell: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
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
  done: { fontWeight: '700' },
});

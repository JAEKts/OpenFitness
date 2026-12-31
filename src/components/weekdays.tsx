import { Pressable, StyleSheet, Text, View } from 'react-native';

import { weekdayName, weekFrom } from '@/lib/weekdays';
import { useFirstWeekday } from '@/state/settings';
import { useTheme } from '@/theme';

type Props = {
  /** 0 for Sunday. */
  chosen: number[];
  onChange: (weekdays: number[]) => void;
};

/** The seven days of the week in a row, to tick some of them. */
export function Weekdays({ chosen, onChange }: Props) {
  const theme = useTheme();
  const week = weekFrom(useFirstWeekday());
  return (
    <View style={styles.week}>
      {week.map((weekday) => {
        const isOn = chosen.includes(weekday);
        return (
          <Pressable
            key={weekday}
            accessibilityRole="checkbox"
            accessibilityLabel={weekdayName(weekday, 'long')}
            aria-checked={isOn}
            onPress={() => onChange(isOn ? chosen.filter((other) => other !== weekday) : [...chosen, weekday].sort())}
            style={[
              styles.day,
              { borderColor: isOn ? theme.ink : theme.edge },
              isOn && { backgroundColor: theme.ink },
            ]}>
            <Text maxFontSizeMultiplier={1.2} style={[styles.letter, { color: isOn ? theme.ground : theme.ink }]}>
              {weekdayName(weekday, 'narrow')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 48, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 16, fontWeight: '700' },
});

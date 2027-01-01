import { StyleSheet, Text, View } from 'react-native';

import { TapShape } from '@/components/tap';
import { Icon } from '@/components/ui';
import { weekdayName, weekFrom } from '@/lib/weekdays';
import { useFirstWeekday } from '@/state/settings';
import { corner, useTheme } from '@/theme';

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
          <TapShape
            key={weekday}
            accessibilityRole="checkbox"
            accessibilityLabel={weekdayName(weekday, 'long')}
            aria-checked={isOn}
            onPress={() => onChange(isOn ? chosen.filter((other) => other !== weekday) : [...chosen, weekday].sort())}
            shape={[
              styles.day,
              isOn ? { backgroundColor: theme.tone, borderColor: theme.cardEdge } : { borderColor: theme.edge },
            ]}
            style={styles.inDay}>
            <Text maxFontSizeMultiplier={1.2} style={[styles.letter, { color: theme.ink }]}>
              {weekdayName(weekday, 'narrow')}
            </Text>
            {isOn && <Icon name="checkmark" size={16} color={theme.ink} />}
          </TapShape>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 4, paddingVertical: 8 },
  day: { flex: 1, borderRadius: corner.box, borderWidth: 1 },
  inDay: { height: 54, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 16, lineHeight: 20, fontWeight: '600' },
});

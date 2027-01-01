import { StyleSheet, View } from 'react-native';

import { Tap, wide } from '@/components/tap';
import { Icon, Txt } from '@/components/ui';
import { dayLetter, today } from '@/lib/dates';
import { type WeekDay, weekText } from '@/lib/training-week';
import { useTheme } from '@/theme';

type Props = {
  days: WeekDay[];
  /** For how many weeks in a row you trained. It's only worth a word from two on. */
  streak: number;
  onPress: () => void;
};

/** This week at a glance: a tick for each day you trained, and a ring for each one that's still planned. */
export function WeekStrip({ days, streak, onPress }: Props) {
  const theme = useTheme();
  const inARow = streak > 1 ? `${streak} weeks in a row` : null;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={['Your week', weekText(days, today()), inARow].filter(Boolean).join(', ')}
      accessibilityHint="Changes what you do on which day"
      onPress={onPress}
      style={[wide, styles.strip]}>
      <View style={styles.days}>
        {days.map(({ day, isDone, isPlanned }) => (
          <View key={day} style={styles.day}>
            <Txt kind="small" quiet={day !== today()} maxFontSizeMultiplier={1.3} style={day === today() && styles.now}>
              {dayLetter(day)}
            </Txt>
            <View
              style={[
                styles.mark,
                isDone && { backgroundColor: theme.green, borderColor: theme.green },
                isPlanned && { borderColor: theme.ink },
              ]}>
              {isDone ? (
                <Icon name="checkmark" size={16} color={theme.onPlate} />
              ) : (
                !isPlanned && <View style={[styles.dot, { backgroundColor: theme.edge }]} />
              )}
            </View>
          </View>
        ))}
      </View>
      {inARow && (
        <Txt kind="small" quiet>
          {inARow}
        </Txt>
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  strip: { gap: 8, paddingTop: 12, paddingBottom: 4 },
  days: { flexDirection: 'row' },
  day: { flex: 1, alignItems: 'center', gap: 4 },
  now: { fontWeight: '700' },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 4, height: 4, borderRadius: 2 },
});

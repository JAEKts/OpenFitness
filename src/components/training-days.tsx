import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { CheckRow, Txt } from '@/components/ui';
import type { Targets } from '@/db/targets';
import { showNumber } from '@/lib/numbers';
import { isTooMuch, targetsFor, type TrainingPlan } from '@/lib/training-days';
import { firstWeekday } from '@/lib/weekdays';
import { useTheme } from '@/theme';

// 1 January 2023 was a Sunday.
const nameOf = (weekday: number, weekdayStyle: 'narrow' | 'long') =>
  new Date(2023, 0, 1 + weekday, 12).toLocaleDateString(undefined, { weekday: weekdayStyle });
const week = Array.from({ length: 7 }, (_, i) => (firstWeekday + i) % 7);

/** Whether a plan can be saved: at least one training day and one rest day, and enough left to eat. */
export const planFits = (plan: TrainingPlan, kcal: number): boolean =>
  plan.weekdays.length > 0 && plan.weekdays.length < 7 && !isTooMuch(kcal, plan);

type Props = {
  /** The same target every day, which the plan spreads differently over the week. */
  targets: Targets;
  carbsName: string;
  isOn: boolean;
  onSwitch: (on: boolean) => void;
  plan: TrainingPlan;
  onChange: (plan: TrainingPlan) => void;
};

/** More to eat on the days you train, taken from the days you don't. */
export function TrainingDays({ targets, carbsName, isOn, onSwitch, plan, onChange }: Props) {
  const theme = useTheme();
  const { weekdays, extra } = plan;
  const toggle = (weekday: number) =>
    onChange({
      ...plan,
      weekdays: weekdays.includes(weekday)
        ? weekdays.filter((other) => other !== weekday)
        : [...weekdays, weekday].sort(),
    });
  const [training, rest] = [true, false].map((trains) => targetsFor(targets, plan, trains));
  const describe = (day: Targets) => `${showNumber(day.kcal)} kcal, ${showNumber(day.carbs)} g ${carbsName}`;

  return (
    <View style={styles.section}>
      <CheckRow
        label="Eat more on the days you train"
        detail="It comes off your rest days, so the week stays the same."
        checked={isOn}
        onChange={onSwitch}
      />
      {isOn && (
        <>
          <View style={styles.week}>
            {week.map((weekday) => {
              const chosen = weekdays.includes(weekday);
              return (
                <Pressable
                  key={weekday}
                  accessibilityRole="checkbox"
                  accessibilityLabel={nameOf(weekday, 'long')}
                  aria-checked={chosen}
                  onPress={() => toggle(weekday)}
                  style={[
                    styles.day,
                    { borderColor: chosen ? theme.ink : theme.line },
                    chosen && { backgroundColor: theme.ink },
                  ]}>
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={[styles.letter, { color: chosen ? theme.ground : theme.ink }]}>
                    {nameOf(weekday, 'narrow')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.line}>
            <Txt style={styles.grow}>Extra on training days</Txt>
            <NumberBox
              kind="whole"
              label="Extra calories on training days"
              value={extra}
              onChange={(value) => onChange({ ...plan, extra: value ?? 0 })}
              style={styles.box}
            />
            <Txt quiet>kcal</Txt>
          </View>
          {weekdays.length === 0 || weekdays.length === 7 ? (
            <Txt>Pick at least one day to train and one to rest.</Txt>
          ) : isTooMuch(targets.kcal, plan) ? (
            <Txt>That would take too much off your rest days. Try fewer calories or fewer training days.</Txt>
          ) : (
            <Txt quiet>
              Training days: {describe(training!)}.{'\n'}Rest days: {describe(rest!)}.
            </Txt>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, paddingVertical: 20 },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 44, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 16, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  box: { width: 88 },
});

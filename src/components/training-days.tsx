import { StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { NumberBox } from '@/components/number-box';
import { FieldRow, SwitchRow, Txt } from '@/components/ui';
import { Weekdays } from '@/components/weekdays';
import type { Targets } from '@/db/targets';
import { showNumber } from '@/lib/numbers';
import { isTooMuch, targetsFor, type TrainingPlan } from '@/lib/training-days';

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
  const { weekdays, extra } = plan;
  const [training, rest] = [true, false].map((trains) => targetsFor(targets, plan, trains));
  const describe = (day: Targets) => `${showNumber(day.kcal)} kcal, ${showNumber(day.carbs)} g ${carbsName}`;

  return (
    <Rows ruled={false}>
      <SwitchRow
        label="Eat more on the days you train"
        detail="It comes off your rest days, so the week stays the same."
        checked={isOn}
        onChange={onSwitch}
      />
      {isOn && (
        <View style={styles.plan}>
          <Weekdays chosen={weekdays} onChange={(next) => onChange({ ...plan, weekdays: next })} />
          <FieldRow label="Extra on training days" unit="kcal">
            <NumberBox
              kind="whole"
              label="Extra calories on training days"
              value={extra}
              onChange={(value) => onChange({ ...plan, extra: value ?? 0 })}
              style={styles.box}
            />
          </FieldRow>
          {weekdays.length === 0 || weekdays.length === 7 ? (
            <Txt>Pick at least one day to train and one to rest.</Txt>
          ) : isTooMuch(targets.kcal, plan) ? (
            <Txt>That would take too much off your rest days. Try fewer calories or fewer training days.</Txt>
          ) : (
            <Txt quiet>
              Training days: {describe(training!)}.{'\n'}Rest days: {describe(rest!)}.
            </Txt>
          )}
        </View>
      )}
    </Rows>
  );
}

const styles = StyleSheet.create({
  plan: { paddingBottom: 16 },
  box: { width: 88 },
});

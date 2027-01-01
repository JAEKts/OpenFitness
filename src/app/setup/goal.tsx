import { useState } from 'react';
import { View } from 'react-native';

import { Rows } from '@/components/card';
import { Section } from '@/components/section';
import { SetupPage } from '@/components/setup-page';
import { CheckRow } from '@/components/ui';
import { getWeighIn, lastWeighIn } from '@/db/body';
import { getGoal } from '@/db/goals';
import { getAbout, getWeightUnit } from '@/db/profile';
import { today } from '@/lib/dates';
import { type GoalKind, isUnderweight, rates } from '@/lib/needs';
import { openPage } from '@/lib/open-page';
import { convertWeight, showWeight } from '@/lib/units';
import { useQuery } from '@/state/database';

const kinds: { kind: GoalKind; label: string; detail: string }[] = [
  { kind: 'gain', label: 'Gain muscle', detail: 'Eat a little more than you burn' },
  { kind: 'maintain', label: 'Stay the same weight', detail: 'Eat what you burn' },
  { kind: 'lose', label: 'Lose fat', detail: 'Eat less than you burn' },
];

/** What each speed means, slowest first, as in `rates`. */
const speeds = {
  gain: ['Slow and steady, with less fat', 'Quicker, but more of it tends to be fat'],
  maintain: [],
  lose: ['Easier to keep up, and to keep your muscle', 'As fast as this app plans for'],
};

export default function YourGoal() {
  const { goal, weightKg, heightCm, unit } = useQuery(({ db }) => {
    const weighIn = getWeighIn(db, today()) ?? lastWeighIn(db, today());
    return {
      goal: getGoal(db),
      weightKg: weighIn && convertWeight(weighIn.value, weighIn.unit, 'kg'),
      heightCm: getAbout(db).heightCm,
      unit: getWeightUnit(db),
    };
  }, []);
  const tooLight = weightKg !== null && heightCm !== null && isUnderweight(weightKg, heightCm);
  const [rate, setRate] = useState<number | null>(goal && !(tooLight && goal.kind === 'lose') ? goal.rate : null);
  const kind = rate === null ? null : rate > 0 ? 'gain' : rate < 0 ? 'lose' : 'maintain';

  return (
    <SetupPage
      step={3}
      title="Your goal"
      next={{
        disabled: rate === null,
        onPress: () => openPage({ pathname: '/setup/result', params: { rate: String(rate) } }),
      }}>
      <View accessibilityRole="radiogroup">
        <Rows>
          {kinds.map((option) => {
            const closed = option.kind === 'lose' && tooLight;
            return (
              <CheckRow
                key={option.kind}
                oneOf
                label={option.label}
                detail={closed ? 'Not offered, because your weight is already low for your height' : option.detail}
                checked={option.kind === kind}
                disabled={closed}
                onChange={() => option.kind !== kind && setRate(rates[option.kind][0])}
              />
            );
          })}
        </Rows>
      </View>
      {kind !== null && kind !== 'maintain' && weightKg !== null && (
        <Section title="How fast?">
          <View accessibilityRole="radiogroup">
            <Rows>
              {rates[kind].map((speed, i) => (
                <CheckRow
                  key={speed}
                  oneOf
                  label={`About ${showWeight((weightKg * Math.abs(speed)) / 100, 'kg', unit)} a week`}
                  detail={speeds[kind][i]}
                  checked={speed === rate}
                  onChange={() => setRate(speed)}
                />
              ))}
            </Rows>
          </View>
        </Section>
      )}
    </SetupPage>
  );
}

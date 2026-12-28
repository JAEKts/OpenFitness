import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Field, SetupPage } from '@/components/setup-page';
import { CheckRow, Txt } from '@/components/ui';
import { getAbout, saveActivity } from '@/db/profile';
import { usualWorkouts } from '@/db/workouts';
import { today } from '@/lib/dates';
import { dayKinds } from '@/lib/needs';
import { useQuery, useSave } from '@/state/database';

/**
 * Daily life and training are asked about apart, because one "activity level" for both is what most
 * people get wrong: four workouts a week don't make up for a desk job.
 */
export default function YourDays() {
  const save = useSave();
  const { about, usual } = useQuery(({ db }) => ({ about: getAbout(db), usual: usualWorkouts(db, today()) }), []);
  const [dayFactor, setDayFactor] = useState(about.dayFactor);
  const [workouts, setWorkouts] = useState(about.workoutsWeek ?? usual);

  return (
    <SetupPage
      step={2}
      title="Your days"
      next={{
        disabled: dayFactor === null || workouts === null,
        onPress: () => {
          save(({ db }) => saveActivity(db, dayFactor!, Math.min(workouts!, 14)));
          router.push('/setup/goal');
        },
      }}>
      <View accessibilityRole="radiogroup">
        <Txt kind="section" style={styles.question}>
          Your day, apart from workouts
        </Txt>
        {dayKinds.map(({ factor, name, example }) => (
          <CheckRow
            key={factor}
            oneOf
            label={name}
            detail={example}
            checked={factor === dayFactor}
            onChange={() => setDayFactor(factor)}
          />
        ))}
      </View>
      <View>
        <Field label="Workouts a week">
          <NumberBox
            kind="whole"
            label="How many workouts a week"
            value={workouts}
            onChange={setWorkouts}
            style={styles.box}
          />
        </Field>
        <Txt quiet>Lifting and cardio, about an hour each.</Txt>
      </View>
    </SetupPage>
  );
}

const styles = StyleSheet.create({ question: { paddingBottom: 6 }, box: { width: 72 } });

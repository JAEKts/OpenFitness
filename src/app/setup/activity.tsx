import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Field, SetupPage } from '@/components/setup-page';
import { CheckRow, Txt } from '@/components/ui';
import { getAbout, saveActivity } from '@/db/profile';
import { usualWorkouts } from '@/db/workouts';
import { today } from '@/lib/dates';
import { walkKinds } from '@/lib/needs';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';

/**
 * Asks for minutes of walking, not for an "activity level". Everyone sees something else in "moderately
 * active", and a step too high adds hundreds of calories.
 */
export default function YourDays() {
  const save = useSave();
  const { about, usual } = useQuery(({ db }) => ({ about: getAbout(db), usual: usualWorkouts(db, today()) }), []);
  const [walkMinutes, setWalkMinutes] = useState(about.walkMinutes);
  const [workouts, setWorkouts] = useState(about.workoutsWeek ?? usual);

  return (
    <SetupPage
      step={2}
      title="Your days"
      next={{
        disabled: walkMinutes === null || workouts === null,
        onPress: () => {
          save(({ db }) => saveActivity(db, walkMinutes!, Math.min(workouts!, 14)));
          openPage('/setup/goal');
        },
      }}>
      <View accessibilityRole="radiogroup">
        <Txt kind="section" heading style={styles.question}>
          How much do you walk on a normal day?
        </Txt>
        <Txt quiet style={styles.question}>
          All of it counts: at work, errands, the dog. Leave out your workouts.
        </Txt>
        {walkKinds.map(({ minutes, name, example }) => (
          <CheckRow
            key={minutes}
            oneOf
            label={name}
            detail={example}
            checked={minutes === walkMinutes}
            onChange={() => setWalkMinutes(minutes)}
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

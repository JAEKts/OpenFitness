import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Rows } from '@/components/card';
import { NumberBox } from '@/components/number-box';
import { Section } from '@/components/section';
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
      <Section title="How much do you walk on a normal day?">
        <Txt quiet>All of it counts: at work, errands, the dog. Leave out your workouts.</Txt>
        <View accessibilityRole="radiogroup">
          <Rows>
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
          </Rows>
        </View>
      </Section>
      <Section title="How often do you work out?">
        <Card>
          <Field label="Workouts a week">
            <NumberBox
              kind="whole"
              label="How many workouts a week"
              value={workouts}
              onChange={setWorkouts}
              style={styles.box}
            />
          </Field>
          <Txt kind="small" quiet>
            Lifting and cardio, about an hour each.
          </Txt>
        </Card>
      </Section>
    </SetupPage>
  );
}

const styles = StyleSheet.create({ box: { width: 72 } });

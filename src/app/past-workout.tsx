import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PickDay } from '@/components/pick-day';
import { Button, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getExercises } from '@/db/sets';
import { getTemplates } from '@/db/templates';
import { lastStart, logWorkout, type StartFrom } from '@/db/workouts';
import { type Day, dayLabel, startOn, today, workoutName } from '@/lib/dates';
import { firstFew, shortName } from '@/lib/text';
import { useQuery, useSave } from '@/state/database';

/** Adds a workout that wasn't logged while it went on: when it was, and what to start from. */
export default function PastWorkout() {
  const params = useLocalSearchParams<{ day?: Day }>();
  const save = useSave();
  const [day, setDay] = useState(params.day ?? today());
  const [isPicking, setPicking] = useState(false);
  const { templates, latest } = useQuery(
    ({ db }) => ({
      templates: getTemplates(db).map((template) => ({
        ...template,
        exercises: getExercises(db, 'template', template.id).map(({ name }) => shortName(name)),
      })),
      latest: lastStart(db),
    }),
    [],
  );
  const start = startOn(day, latest);

  function log(name: string, from?: StartFrom) {
    const id = save(({ db }) => logWorkout(db, day, name, start, from));
    router.replace({ pathname: '/workout/[id]', params: { id } });
  }

  return (
    <Page header={<Header back title="Log a workout" />}>
      <LinkRow label="Day" detail={dayLabel(day)} onPress={() => setPicking(true)} />
      <Rule />
      <View style={styles.content}>
        <Button label="Empty workout" onPress={() => log(workoutName(start))} />
        <Txt quiet>You can change the time and the length afterwards.</Txt>
      </View>
      {templates.length > 0 && (
        <>
          <Txt kind="section" heading style={styles.heading}>
            From a template
          </Txt>
          {templates.map(({ id, name, exercises }) => (
            <View key={id}>
              <LinkRow
                label={name}
                detail={firstFew(exercises) || 'No exercises yet'}
                onPress={() => log(name, { holder: 'template', id })}
              />
              <Rule />
            </View>
          ))}
        </>
      )}
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        title="Which day was it?"
        green="workouts"
        day={day}
        onChoose={(next) => {
          setDay(next);
          setPicking(false);
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10, paddingVertical: 16 },
  heading: { paddingTop: 8, paddingBottom: 4 },
});

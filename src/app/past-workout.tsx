import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Rows } from '@/components/card';
import { PickDay } from '@/components/pick-day';
import { Section } from '@/components/section';
import { Button, Header, LinkRow, Page, Txt } from '@/components/ui';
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
      <Rows>
        <LinkRow label="Day" value={dayLabel(day)} onPress={() => setPicking(true)} />
      </Rows>
      <Txt quiet>You can change the time and the length afterwards.</Txt>
      <Button label="Empty workout" onPress={() => log(workoutName(start))} />
      {templates.length > 0 && (
        <Section title="From a template">
          <Rows>
            {templates.map(({ id, name, exercises }) => (
              <LinkRow
                key={id}
                label={name}
                detail={firstFew(exercises) || 'No exercises yet'}
                onPress={() => log(name, { holder: 'template', id })}
              />
            ))}
          </Rows>
        </Section>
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

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExerciseSets } from '@/components/exercise-sets';
import { Sheet } from '@/components/sheet';
import { Button, Header, IconButton, Page, Txt } from '@/components/ui';
import { getWeightUnit } from '@/db/profile';
import { getExercises } from '@/db/sets';
import { getTemplate, removeTemplate } from '@/db/templates';
import { currentWorkout, startWorkout } from '@/db/workouts';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';

/** The plan for a workout you repeat. Everything saves as you type. */
export default function TemplatePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const [asking, setAsking] = useState<'options' | 'delete' | null>(null);
  const { template, exercises, unit, busy } = useQuery(
    ({ db }) => ({
      template: getTemplate(db, id),
      exercises: getExercises(db, 'template', id),
      unit: getWeightUnit(db),
      busy: currentWorkout(db) !== null,
    }),
    [id],
  );
  const close = () => setAsking(null);

  if (!template) {
    return (
      <Page header={<Header back title="Template" />}>
        <Txt>This template was deleted.</Txt>
      </Page>
    );
  }

  return (
    <Page
      header={
        <Header back title={template.name}>
          <IconButton label="Template options" icon="ellipsis-horizontal" onPress={() => setAsking('options')} />
        </Header>
      }>
      <Txt quiet>
        {exercises.length === 0
          ? 'Add the exercises you want in this workout.'
          : 'Set the weights and reps to start with. Changes save by themselves.'}
      </Txt>
      {exercises.map((exercise) => (
        <ExerciseSets key={exercise.id} holder="template" exercise={exercise} unit={unit} />
      ))}

      <View style={styles.actions}>
        <Button
          icon="add"
          label="Add exercises"
          look={exercises.length === 0 ? 'filled' : 'outlined'}
          onPress={() => router.push({ pathname: '/add-exercise', params: { holder: 'template', id } })}
        />
        {exercises.length > 0 && !busy && (
          <Button
            label="Start workout"
            onPress={() => {
              const workout = save(({ db }) => startWorkout(db, today(), template.name, { holder: 'template', id }));
              router.replace({ pathname: '/workout/[id]', params: { id: workout } });
            }}
          />
        )}
      </View>

      <Sheet open={asking === 'options'} onClose={close} title={template.name}>
        <Button
          look="outlined"
          label="Rename"
          onPress={() => {
            close();
            router.push({ pathname: '/name', params: { of: 'template', id } });
          }}
        />
        <Button look="outlined" icon="trash-outline" label="Delete template" onPress={() => setAsking('delete')} />
      </Sheet>
      <Sheet
        open={asking === 'delete'}
        onClose={close}
        title={`Delete the ${template.name} template?`}
        text="Workouts you’ve already done with it stay in your history.">
        <Button
          icon="trash-outline"
          label="Delete template"
          onPress={() => {
            close();
            goBack();
            save(({ db }) => removeTemplate(db, id));
          }}
        />
        <Button look="outlined" label="Keep it" onPress={close} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({ actions: { gap: 12, paddingTop: 20 } });

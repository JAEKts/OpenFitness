import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExerciseBlocks } from '@/components/exercise-blocks';
import { Sheet } from '@/components/sheet';
import { Button, Header, IconButton, Page, Txt } from '@/components/ui';
import { getUnits } from '@/db/profile';
import { getExercises } from '@/db/sets';
import { getTemplate, getTemplates, moveTemplate, removeTemplate } from '@/db/templates';
import { currentWorkout, startWorkout } from '@/db/workouts';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';

/** The plan for a workout you repeat. Everything saves as you type. */
export default function TemplatePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const [asking, setAsking] = useState<'options' | 'delete' | null>(null);
  const { template, exercises, units, busy, place, places } = useQuery(
    ({ db }) => ({
      template: getTemplate(db, id),
      exercises: getExercises(db, 'template', id),
      units: getUnits(db),
      busy: currentWorkout(db) !== null,
      place: getTemplates(db).findIndex((other) => other.id === id) + 1,
      places: getTemplates(db).length,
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
      <ExerciseBlocks holder="template" id={id} exercises={exercises} units={units} />

      <View style={styles.actions}>
        <Button
          icon="add"
          label="Add exercises"
          look={exercises.length === 0 ? 'filled' : 'outlined'}
          onPress={() => openPage({ pathname: '/add-exercise', params: { holder: 'template', id } })}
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
            openPage({ pathname: '/name', params: { of: 'template', id } });
          }}
        />
        {places > 1 && (
          <>
            <Txt quiet>
              Number {place} of {places} in your list
            </Txt>
            <View style={styles.pair}>
              {(['up', 'down'] as const).map((direction) => (
                <View key={direction} style={styles.half}>
                  <Button
                    look="outlined"
                    icon={direction === 'up' ? 'arrow-up' : 'arrow-down'}
                    label={direction === 'up' ? 'Move up' : 'Move down'}
                    disabled={direction === 'up' ? place === 1 : place === places}
                    onPress={() => save(({ db }) => moveTemplate(db, id, direction))}
                  />
                </View>
              ))}
            </View>
          </>
        )}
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

const styles = StyleSheet.create({
  actions: { gap: 12, paddingTop: 20 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});

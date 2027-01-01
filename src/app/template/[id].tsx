import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExerciseBlocks } from '@/components/exercise-blocks';
import { MenuRow, MoveRow } from '@/components/menu-row';
import { Sheet } from '@/components/sheet';
import { Button, CheckRow, Header, IconButton, Page, Txt } from '@/components/ui';
import { getFolders, putInFolder } from '@/db/folders';
import { getUnits } from '@/db/profile';
import { getExercises } from '@/db/sets';
import { besideTemplate, getTemplate, moveTemplate, removeTemplate } from '@/db/templates';
import { currentWorkout, startWorkout } from '@/db/workouts';
import { today } from '@/lib/dates';
import { shareText } from '@/lib/files';
import { goBack } from '@/lib/go-back';
import { openPage } from '@/lib/open-page';
import { templateText } from '@/lib/share-text';
import { useQuery, useSave } from '@/state/database';
import { between } from '@/theme';

/** The plan for a workout you repeat. Everything saves as you type. */
export default function TemplatePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const [asking, setAsking] = useState<'options' | 'folder' | 'delete' | null>(null);
  const { template, exercises, units, busy, place, places, folders } = useQuery(
    ({ db }) => ({
      template: getTemplate(db, id),
      exercises: getExercises(db, 'template', id),
      units: getUnits(db),
      busy: currentWorkout(db) !== null,
      place: besideTemplate(db, id).findIndex((other) => other.id === id) + 1,
      places: besideTemplate(db, id).length,
      folders: getFolders(db),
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

  const folder = folders.find((one) => one.id === template.folderId);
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
          look={exercises.length === 0 ? 'filled' : 'tonal'}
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
        <View>
          <MenuRow
            icon="create-outline"
            label="Rename"
            onPress={() => {
              close();
              openPage({ pathname: '/name', params: { of: 'template', id } });
            }}
          />
          <MenuRow
            icon="folder-outline"
            label={folder ? 'Change the folder' : 'Put in a folder'}
            detail={folder?.name}
            onPress={() => {
              if (folders.length > 0) return setAsking('folder');
              close();
              openPage({ pathname: '/name', params: { of: 'new-folder', id } });
            }}
          />
          {places > 1 && (
            <MoveRow
              place={`${place} of ${places}`}
              canGoUp={place > 1}
              canGoDown={place < places}
              onMove={(direction) => save(({ db }) => moveTemplate(db, id, direction))}
            />
          )}
          {exercises.length > 0 && (
            <MenuRow
              icon="share-social-outline"
              label="Share as text"
              onPress={() => {
                close();
                shareText(templateText(template, exercises, units));
              }}
            />
          )}
          <MenuRow icon="trash-outline" label="Delete template" onPress={() => setAsking('delete')} />
        </View>
      </Sheet>
      <Sheet open={asking === 'folder'} onClose={close} title="Folder">
        <View>
          {[...folders, { id: null, name: 'No folder' }].map((one) => (
            <CheckRow
              key={one.id}
              oneOf
              label={one.name}
              checked={one.id === template.folderId}
              onChange={() => {
                save(({ db }) => putInFolder(db, id, one.id));
                close();
              }}
            />
          ))}
        </View>
        <Button
          look="tonal"
          icon="add"
          label="New folder"
          onPress={() => {
            close();
            openPage({ pathname: '/name', params: { of: 'new-folder', id } });
          }}
        />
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
        <Button look="tonal" label="Keep it" onPress={close} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  actions: { gap: between, paddingTop: 8 },
});

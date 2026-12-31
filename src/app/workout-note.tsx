import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLeaveGuard } from '@/components/leave-guard';
import { TextBox } from '@/components/text-box';
import { Button, Header, Page, Txt } from '@/components/ui';
import { getExercises, type Holder, noteExercise, pinNote } from '@/db/sets';
import { getWorkout, noteWorkout } from '@/db/workouts';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';

/** A note about a whole workout, or with `row`, about one exercise in a workout or template. */
type Params = { of: Holder; id: string; row?: string };

export default function WorkoutNote() {
  const { of, id, row } = useLocalSearchParams<Params>();
  const save = useSave();
  const saved = useQuery(
    ({ db }) => {
      const exercise = row === undefined ? undefined : getExercises(db, of, id).find((one) => one.id === row);
      return exercise
        ? { exercise, note: exercise.notes ?? '', pinned: exercise.pinnedNote ?? '' }
        : { exercise: null, note: getWorkout(db, id)?.notes ?? '', pinned: '' };
    },
    [of, id, row],
  );
  const { exercise } = saved;
  const [note, setNote] = useState(saved.note);
  const [pinned, setPinned] = useState(saved.pinned);
  const { leave, question } = useLeaveGuard([note, pinned]);
  const isChanged = note.trim() !== saved.note || pinned.trim() !== saved.pinned;

  function confirm() {
    save(({ db }) => {
      if (exercise) {
        noteExercise(db, of, exercise.id, note.trim() || null);
        pinNote(db, exercise.exerciseId, pinned.trim() || null);
      } else noteWorkout(db, id, note.trim() || null);
    });
    leave(goBack);
  }

  return (
    <Page header={<Header back title={exercise ? exercise.name : 'Note'} />}>
      <View style={styles.content}>
        <Txt kind="section" heading>
          {!exercise ? 'About this workout' : of === 'workout' ? 'Just this time' : 'In this template'}
        </Txt>
        <TextBox
          label={!exercise ? 'Note' : of === 'workout' ? 'Note for this time' : 'Note for this template'}
          value={note}
          onChange={setNote}
          placeholder={
            !exercise
              ? 'Such as slept badly, or a new gym'
              : of === 'workout'
                ? 'Such as paused reps, or a sore shoulder'
                : 'Such as paused reps, or slow on the way down'
          }
          autoFocus
          multiline
          returnKeyType="default"
          autoCapitalize="sentences"
          maxLength={2000}
          style={styles.box}
        />
        {exercise && (
          <>
            <Txt kind="section" heading>
              Every time
            </Txt>
            <TextBox
              label="Note for every time"
              value={pinned}
              onChange={setPinned}
              placeholder="Such as seat at 4, or feet on the edge"
              multiline
              returnKeyType="default"
              autoCapitalize="sentences"
              maxLength={500}
              style={styles.box}
            />
          </>
        )}
        <Button label="Save" disabled={!isChanged} onPress={confirm} />
      </View>
      {question}
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingTop: 8 },
  box: { minHeight: 96, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, textAlignVertical: 'top' },
});

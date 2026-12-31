import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { ExerciseBlocks } from '@/components/exercise-blocks';
import { workoutTotals } from '@/components/history';
import { MenuRow } from '@/components/menu-row';
import { RestBar } from '@/components/rest-bar';
import { Sheet } from '@/components/sheet';
import { Button, Header, Icon, IconButton, Page, Txt } from '@/components/ui';
import { records, recordSets } from '@/db/history';
import { getUsualRest, getUnits } from '@/db/profile';
import { getExercises, lineUp, type LoggedExercise, tickSet } from '@/db/sets';
import { getTemplate, goesBeyondTemplate, updateTemplate } from '@/db/templates';
import type { Db } from '@/db/types';
import {
  currentWorkout,
  finishWorkout,
  getSummary,
  getWorkout,
  lastTime,
  removeWorkout,
  startWorkout,
} from '@/db/workouts';
import { clockTime, dayLabel, today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { shareText } from '@/lib/files';
import { fillIn } from '@/lib/hints';
import { openPage } from '@/lib/open-page';
import { restAfter } from '@/lib/rest';
import { showSet } from '@/lib/set-summary';
import { workoutText } from '@/lib/share-text';
import { missingFrom } from '@/lib/tracking';
import { useQuery, useSave } from '@/state/database';
import { startRest, stopRest } from '@/state/rest';
import { useSettings } from '@/state/settings';
import { say } from '@/state/toast';
import { useTheme } from '@/theme';

/** What the page is asking about, one sheet at a time. */
type Asking = 'finish' | 'nothing ticked' | 'options' | 'delete' | 'update template' | 'save template';

export default function WorkoutPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const { screenOn, recordNotice } = useSettings();
  const [asking, setAsking] = useState<Asking | null>(null);
  const { workout, exercises, last, template, isNew, units } = useQuery(
    ({ db }) => {
      const found = getWorkout(db, id);
      const list = found ? getExercises(db, 'workout', id) : [];
      const template = found?.templateId ? getTemplate(db, found.templateId) : null;
      return {
        workout: found,
        exercises: list,
        last: list.map(({ exerciseId }) => lastTime(db, exerciseId, found!)),
        template,
        /** Whether it went beyond the template. Only asked about once it's over. */
        isNew: template !== null && goesBeyondTemplate(db, template.id, id),
        units: getUnits(db),
      };
    },
    [id],
  );
  const running = workout?.finishedAt === null;
  const sets = exercises.flatMap((exercise) => exercise.sets);
  const unticked = sets.filter((set) => !set.done).length;

  const close = () => setAsking(null);
  const leave = () => {
    close();
    router.dismissTo('/');
  };

  function finish() {
    stopRest();
    save(({ db }) => finishWorkout(db, id));
    if (isNew) setAsking('update template');
    else if (!template) setAsking('save template');
    else leave();
  }

  /** Ticking a set starts the rest after it. Taking a tick back stops it. */
  function rest(setId: string, done: boolean) {
    if (done && recordNotice) celebrate(setId);
    const plan =
      done && save(({ db }) => restAfter(filled(getExercises(db, 'workout', id), db), setId, getUsualRest(db), units));
    if (plan) startRest(plan);
    else stopRest();
  }

  /** The exercises with last time's numbers in every empty box, the way they show there. */
  const filled = (list: LoggedExercise[], db: Db) =>
    list.map((exercise) => ({
      ...exercise,
      sets: fillIn(
        exercise.sets,
        lineUp(exercise.sets, lastTime(db, exercise.exerciseId, workout!)),
        units.weight,
        exercise.range,
      ),
    }));

  /** For a workout that's added afterwards. What has no numbers yet stays as it is. */
  function tickAll() {
    save(({ db }) => {
      for (const { tracking, sets } of filled(getExercises(db, 'workout', id), db)) {
        for (const set of sets) if (!set.done && !missingFrom(tracking, set)) tickSet(db, set.id, true, set);
      }
    });
  }

  function celebrate(setId: string) {
    const record = save(({ db }) => {
      const exercise = getExercises(db, 'workout', id).find((one) => one.sets.some((set) => set.id === setId))!;
      return recordSets(db, id, exercise).has(setId)
        ? { exercise, set: exercise.sets.find((set) => set.id === setId)! }
        : null;
    });
    if (record) say(`New record: ${showSet(record.exercise.tracking, record.set, units)}`);
  }

  function askToFinish() {
    if (unticked === sets.length) setAsking('nothing ticked');
    else if (unticked > 0) setAsking('finish');
    else finish();
  }

  function remove() {
    // From today's page or from the history, whichever this was opened from.
    if (running) {
      stopRest();
      leave();
    } else goBack();
    save(({ db }) => removeWorkout(db, id));
  }

  function openNote() {
    close();
    openPage({ pathname: '/workout-note', params: { of: 'workout', id } });
  }

  function saveAsTemplate() {
    close();
    openPage({ pathname: '/name', params: { of: 'template-from', id } });
  }

  if (!workout) {
    return (
      <Page header={<Header back title="Workout" />}>
        <Txt>This workout was deleted.</Txt>
      </Page>
    );
  }

  return (
    <Page
      footer={running && <RestBar />}
      header={
        <Header back title={workout.name}>
          {running && exercises.length > 0 && <Button look="small" label="Finish" onPress={askToFinish} />}
          <IconButton label="Workout options" icon="ellipsis-horizontal" onPress={() => setAsking('options')} />
        </Header>
      }>
      {running && screenOn && <ScreenOn />}
      {running ? <Elapsed since={workout.startedAt} /> : <Finished id={id} />}
      {workout.notes && (
        <Pressable accessibilityRole="button" accessibilityHint="Changes the note" onPress={openNote}>
          <Txt style={styles.notes}>{workout.notes}</Txt>
        </Pressable>
      )}
      {!running && unticked > 0 && (
        <View style={styles.actions}>
          <Txt quiet>Only ticked sets count.</Txt>
          <Button look="outlined" label="Tick every set" onPress={tickAll} />
        </View>
      )}

      <ExerciseBlocks
        holder="workout"
        id={id}
        exercises={exercises}
        last={last}
        units={units}
        onTick={running ? rest : undefined}
      />

      <View style={styles.actions}>
        {exercises.length === 0 && <Txt quiet>Add your first exercises, then log each set as you go.</Txt>}
        <Button
          icon="add"
          label="Add exercises"
          look={exercises.length === 0 ? 'filled' : 'outlined'}
          onPress={() => openPage({ pathname: '/add-exercise', params: { holder: 'workout', id } })}
        />
      </View>

      <Sheet
        open={asking === 'finish'}
        onClose={close}
        title="Finish workout?"
        text={
          unticked === 1
            ? 'One set isn’t ticked, so it will be left out.'
            : `${unticked} sets aren’t ticked, so they will be left out.`
        }>
        <Button label="Finish workout" onPress={finish} />
        <Button look="outlined" label="Keep going" onPress={close} />
      </Sheet>
      <Sheet
        open={asking === 'nothing ticked'}
        onClose={close}
        title="Nothing is ticked yet"
        text="Tick a set to count it, or discard this workout.">
        <Button label="Keep going" onPress={close} />
        <Button look="outlined" icon="trash-outline" label="Discard workout" onPress={remove} />
      </Sheet>
      <Sheet
        open={asking === 'update template'}
        onClose={leave}
        title={`Update the ${template?.name ?? ''} template?`}
        text="Next time, it will start with today’s weights, reps, rests and supersets, and anything you added. What you skipped stays in it.">
        <Button
          label="Update template"
          onPress={() => {
            save(({ db }) => updateTemplate(db, template!.id, id));
            leave();
          }}
        />
        <Button look="outlined" label="Keep it as it was" onPress={leave} />
      </Sheet>
      <Sheet
        open={asking === 'save template'}
        onClose={leave}
        title="Save it as a template?"
        text="Next time, you can start with these exercises, weights and reps already filled in.">
        <Button label="Save as template" onPress={saveAsTemplate} />
        <Button look="outlined" label="No thanks" onPress={leave} />
      </Sheet>
      <Sheet open={asking === 'options'} onClose={close} title={workout.name}>
        <MenuRow
          icon="create-outline"
          label="Rename"
          onPress={() => {
            close();
            openPage({ pathname: '/name', params: { of: 'workout', id } });
          }}
        />
        <MenuRow
          icon="document-text-outline"
          label={workout.notes ? 'Change the note' : 'Add a note'}
          onPress={openNote}
        />
        {!running && (
          <MenuRow
            icon="time-outline"
            label="Change the day and time"
            onPress={() => {
              close();
              openPage({ pathname: '/workout-time', params: { id } });
            }}
          />
        )}
        {sets.some((set) => set.done) && (
          <MenuRow icon="bookmark-outline" label="Save as template" onPress={saveAsTemplate} />
        )}
        {!running && <DoAgain id={id} name={workout.name} onStart={close} />}
        {!running && sets.some((set) => set.done) && (
          <MenuRow
            icon="share-social-outline"
            label="Share as text"
            onPress={() => {
              close();
              shareText(workoutText(workout, exercises, units));
            }}
          />
        )}
        {running && (
          <MenuRow
            icon="settings-outline"
            label="Workout settings"
            onPress={() => {
              close();
              openPage('/settings/workouts');
            }}
          />
        )}
        <MenuRow
          icon="trash-outline"
          label={running ? 'Discard workout' : 'Delete workout'}
          onPress={() => setAsking('delete')}
        />
      </Sheet>
      <Sheet
        open={asking === 'delete'}
        onClose={close}
        title={running ? 'Discard this workout?' : 'Delete this workout?'}
        text="Every set in it goes too.">
        <Button icon="trash-outline" label={running ? 'Discard workout' : 'Delete workout'} onPress={remove} />
        <Button look="outlined" label="Keep it" onPress={close} />
      </Sheet>
    </Page>
  );
}

/** Keeps the phone from locking, for as long as it's on the page. */
function ScreenOn() {
  useKeepAwake();
  return null;
}

/** When it was, how long it took, and what it added up to. */
function Finished({ id }: { id: string }) {
  const theme = useTheme();
  const { summary, beaten, units } = useQuery(
    ({ db }) => ({
      summary: getSummary(db, id),
      beaten: records(db, id).get(id)?.size ?? 0,
      units: getUnits(db),
    }),
    [id],
  );
  if (!summary) return null;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Changes the day and time"
        onPress={() => openPage({ pathname: '/workout-time', params: { id } })}
        style={({ pressed }) => [styles.when, pressed && styles.pressed]}>
        <Txt quiet>
          {dayLabel(summary.day)} at {clockTime(summary.startedAt)}
        </Txt>
        <Icon name="create-outline" size={16} color={theme.quiet} />
      </Pressable>
      <Txt quiet>{workoutTotals(summary, beaten, units)}</Txt>
    </View>
  );
}

function DoAgain({ id, name, onStart }: { id: string; name: string; onStart: () => void }) {
  const save = useSave();
  const busy = useQuery(({ db }) => currentWorkout(db), []);
  return (
    <MenuRow
      icon="refresh"
      label="Do it again"
      note={busy ? `After you finish ${busy.name}` : undefined}
      disabled={busy !== null}
      onPress={() => {
        onStart();
        const next = save(({ db }) => startWorkout(db, today(), name, { holder: 'workout', id }));
        openPage({ pathname: '/workout/[id]', params: { id: next } });
      }}
    />
  );
}

const styles = StyleSheet.create({
  notes: { paddingTop: 8 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  pressed: { opacity: 0.6 },
  actions: { gap: 12, paddingTop: 20 },
});

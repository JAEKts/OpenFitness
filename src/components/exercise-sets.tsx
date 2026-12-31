import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { RestTime } from '@/components/rest-time';
import { SetHeadings, SetRow } from '@/components/set-row';
import { Sheet } from '@/components/sheet';
import { Button, Choice, IconButton, Rule, Txt } from '@/components/ui';
import { getUsualRest } from '@/db/profile';
import {
  addSet,
  changeSetType,
  type Holder,
  joinNext,
  leaveSuperset,
  lineUp,
  type LoggedExercise,
  type LoggedSet,
  moveExercise,
  removeExercise,
  removeSet,
  restoreExercise,
  restoreSet,
  setRest,
} from '@/db/sets';
import { hintsFor } from '@/lib/hints';
import { openPage } from '@/lib/open-page';
import { showRest } from '@/lib/rest';
import { showSet } from '@/lib/set-summary';
import type { SetNumbers, SetType } from '@/lib/tracking';
import type { Units, WeightUnit } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';
import { isLarge, useTheme, useZoom } from '@/theme';

const setTypes: { value: SetType; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'warmup', label: 'Warm-up' },
  { value: 'drop', label: 'Drop set' },
  { value: 'failure', label: 'To failure' },
];
const letters = { warmup: 'W', drop: 'D', failure: 'F' };

type Row = { set: LoggedSet; label: string; spoken: string; last: LoggedSet | undefined; hint: SetNumbers | null };

/** Numbers the sets, and finds what to show beside each one and in its empty boxes. */
function toRows(sets: LoggedSet[], lastSets: LoggedSet[], unit: WeightUnit): Row[] {
  const partners = lineUp(sets, lastSets);
  const hints = hintsFor(sets, partners, unit);
  let warmUps = 0;
  let working = 0;
  return sets.map((set, i) => {
    const isWarmUp = set.type === 'warmup';
    if (isWarmUp) warmUps++;
    else working++;
    const label = set.type === 'normal' ? String(working) : letters[set.type];
    const spoken = isWarmUp ? `Warm-up ${warmUps}` : `Set ${working}`;
    return { set, label, spoken, last: partners[i], hint: hints[i]! };
  });
}

type Props = {
  holder: Holder;
  exercise: LoggedExercise;
  /** In a superset, the exercise that comes straight after, or null for the last one. */
  superset?: { then: string | null } | null;
  /** What this one, or its superset, can be made a superset with. */
  below?: string | null;
  lastSets?: LoggedSet[];
  units: Units;
  /** Only while a workout is going on. */
  onTick?: (setId: string, done: boolean) => void;
};

/** One exercise with its sets, in a workout or a template. Everything saves as you type. */
export function ExerciseSets({ holder, exercise, superset = null, below = null, lastSets = [], units, onTick }: Props) {
  const theme = useTheme();
  const save = useSave();
  const [asking, setAsking] = useState<'exercise' | Row | null>(null);
  const rows = toRows(exercise.sets, lastSets, units.weight);
  // With large text there's no room for that column, so it's a line above the sets.
  const isTall = isLarge(useZoom());
  const kind = { holder, tracking: exercise.tracking, units, hasLast: lastSets.length > 0 && !isTall };
  const row = asking !== 'exercise' ? asking : null;
  const close = () => setAsking(null);
  const usualRest = useQuery(({ db }) => getUsualRest(db), []);
  const rest = exercise.rest ?? usualRest;
  const canRest = holder === 'template' || onTick !== undefined;

  function remove() {
    const before = save(({ db }) => removeExercise(db, holder, exercise.id));
    say(`Removed ${exercise.name}`, () => save(({ db }) => restoreExercise(db, holder, exercise.id, before)));
    close();
  }

  function removeOne({ set, spoken }: Row) {
    save(({ db }) => removeSet(db, holder, set.id));
    say(`Removed ${spoken.toLowerCase()} of ${exercise.name}`, () => save(({ db }) => restoreSet(db, holder, set.id)));
    close();
  }

  return (
    <View style={styles.exercise}>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="link"
          accessibilityHint="Shows how to do it and your past sets"
          onPress={() => openPage({ pathname: '/exercise/[id]', params: { id: exercise.exerciseId } })}
          style={({ pressed }) => [styles.name, pressed && styles.pressed]}>
          <Txt kind="section">{exercise.name}</Txt>
        </Pressable>
        <IconButton
          label={`${exercise.name} options`}
          icon="ellipsis-horizontal"
          onPress={() => setAsking('exercise')}
        />
      </View>
      {exercise.notes && <Txt quiet>{exercise.notes}</Txt>}
      {isTall && lastSets.length > 0 && (
        <Txt quiet>Last time: {lastSets.map((set) => showSet(exercise.tracking, set, units, true)).join(', ')}</Txt>
      )}
      {rows.length > 0 && <SetHeadings {...kind} />}
      {rows.map((item) => (
        <SetRow key={item.set.id} {...kind} {...item} onOptions={() => setAsking(item)} onTick={onTick} />
      ))}
      <View style={styles.under}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add set to ${exercise.name}`}
          onPress={() => save(({ db }) => addSet(db, holder, exercise.id))}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
          <Ionicons name="add" size={20} color={theme.ink} />
          <Txt style={styles.addLabel}>Add set</Txt>
        </Pressable>
        {superset?.then && (
          <View style={[styles.add, styles.then]}>
            <Txt quiet style={styles.thenName}>
              Then {superset.then}
            </Txt>
          </View>
        )}
        {canRest && !superset?.then && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Change the rest for ${exercise.name}, now ${rest === 0 ? 'off' : showRest(rest)}`}
            onPress={() => setAsking('exercise')}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
            <Txt quiet>{rest === 0 ? 'No rest timer' : `Rest ${showRest(rest)}`}</Txt>
          </Pressable>
        )}
      </View>
      <Rule />

      <Sheet open={asking === 'exercise'} onClose={close} title={exercise.name}>
        {canRest && !superset?.then && (
          <RestTime
            label={superset ? 'Rest after the superset' : 'Rest after each set'}
            seconds={rest}
            onChange={(seconds) => save(({ db }) => setRest(db, holder, exercise.id, seconds))}
          />
        )}
        <View style={styles.pair}>
          {(['up', 'down'] as const).map((direction) => (
            <View key={direction} style={styles.name}>
              <Button
                look="outlined"
                icon={direction === 'up' ? 'arrow-up' : 'arrow-down'}
                label={direction === 'up' ? 'Move up' : 'Move down'}
                onPress={() => save(({ db }) => moveExercise(db, holder, exercise.id, direction))}
              />
            </View>
          ))}
        </View>
        {below && (
          <Button
            look="outlined"
            icon="link-outline"
            label={superset ? `Add ${below} to the superset` : `Superset with ${below}`}
            onPress={() => {
              save(({ db }) => joinNext(db, holder, exercise.id));
              close();
            }}
          />
        )}
        {superset && (
          <Button
            look="outlined"
            icon="unlink-outline"
            label="Take out of the superset"
            onPress={() => {
              save(({ db }) => leaveSuperset(db, holder, exercise.id));
              close();
            }}
          />
        )}
        <Button look="outlined" icon="trash-outline" label={`Remove from ${holder}`} onPress={remove} />
      </Sheet>
      <Sheet open={row !== null} onClose={close} title={row ? `${exercise.name}, ${row.spoken.toLowerCase()}` : ''}>
        <Choice
          options={setTypes}
          value={row?.set.type ?? 'normal'}
          onChange={(type) => {
            if (row) save(({ db }) => changeSetType(db, holder, row.set.id, type));
            close();
          }}
        />
        <Txt quiet>Warm-ups don’t count towards your totals and records.</Txt>
        <Button look="outlined" icon="trash-outline" label="Remove set" onPress={() => row && removeOne(row)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  exercise: { paddingTop: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, minHeight: 48, justifyContent: 'center' },
  under: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingRight: 8 },
  then: { flexShrink: 1 },
  thenName: { flexShrink: 1, textAlign: 'right' },
  addLabel: { fontWeight: '600' },
  pair: { flexDirection: 'row', gap: 10 },
  pressed: { opacity: 0.6 },
});

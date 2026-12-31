import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PlatePicture } from '@/components/plates';
import { RepRange } from '@/components/rep-range';
import { RestTime } from '@/components/rest-time';
import { SetHeadings, SetRow } from '@/components/set-row';
import { Sheet } from '@/components/sheet';
import { Button, Choice, IconButton, Rule, Txt } from '@/components/ui';
import { recordSets } from '@/db/history';
import { getUsualRest } from '@/db/profile';
import {
  addSet,
  addWarmUps,
  changeSetType,
  type Holder,
  joinNext,
  leaveSuperset,
  lineUp,
  type LoggedExercise,
  type LoggedSet,
  moveExercise,
  raiseWeight,
  removeExercise,
  removeSet,
  restoreExercise,
  restoreSet,
  setBar,
  setEffort,
  setRange,
  setRest,
} from '@/db/sets';
import { effortChoices, hasEffort } from '@/lib/effort';
import { hintsFor, withHint } from '@/lib/hints';
import { openPage } from '@/lib/open-page';
import { barFor, bars, warmUpSets } from '@/lib/plates';
import { showNumber } from '@/lib/numbers';
import { nextWeight, smallestStep } from '@/lib/progression';
import { showRest, upNow } from '@/lib/rest';
import { showSet } from '@/lib/set-summary';
import { platesOf } from '@/lib/settings';
import { unbroken } from '@/lib/text';
import { setFields, type SetNumbers, type SetType } from '@/lib/tracking';
import { convertWeight, type Units, type WeightUnit } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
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
function toRows({ sets, range }: LoggedExercise, lastSets: LoggedSet[], unit: WeightUnit): Row[] {
  const partners = lineUp(sets, lastSets);
  const hints = hintsFor(sets, partners, unit, range);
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
  /** The workout or template it's in. */
  holderId: string;
  exercise: LoggedExercise;
  /** In a superset, the exercise that comes straight after, or null for the last one. */
  superset?: { then: string | null } | null;
  /** What this one, or its superset, can be made a superset with. */
  below?: string | null;
  lastSets?: LoggedSet[];
  units: Units;
  /** The set to bring into sight, if it's one of these. */
  next: string | null;
  /** The set to ask about, how hard it was. */
  asked: string | null;
  /** Only while a workout is going on. */
  onTick?: (setId: string, done: boolean) => void;
};

/** One exercise with its sets, in a workout or a template. Everything saves as you type. */
export function ExerciseSets(props: Props) {
  const { holder, holderId, exercise, superset = null, below = null, lastSets = [], units, onTick } = props;
  const theme = useTheme();
  const save = useSave();
  const settings = useSettings();
  const [asking, setAsking] = useState<'exercise' | Row | null>(null);
  const beaten = useQuery(
    ({ db }) => (holder === 'workout' ? recordSets(db, holderId, exercise) : new Set<string>()),
    [holder, holderId, exercise],
  );
  const rows = toRows(exercise, lastSets, units.weight);
  const toDo = holder === 'workout' ? upNow(exercise.sets) : undefined;
  // With large text there's no room for that column, so it's a line above the sets.
  const isTall = isLarge(useZoom());
  const { range } = exercise;
  const kind = { holder, tracking: exercise.tracking, units, hasLast: lastSets.length > 0 && !isTall, range };
  const row = asking !== 'exercise' ? asking : null;
  const close = () => setAsking(null);
  const usualRest = useQuery(({ db }) => getUsualRest(db), []);
  const rest = exercise.rest ?? usualRest;
  const canRest = holder === 'template' || onTick !== undefined;
  const hasWeight = exercise.tracking === 'weight_reps';
  const barIn = (unit: WeightUnit) => (hasWeight ? barFor(exercise.equipment, exercise.barKg, unit) : null);
  const bar = barIn(units.weight);

  // Time for more weight, until there's a set done or it's in the boxes already.
  const more = nextWeight(
    lastSets,
    range,
    smallestStep(exercise.equipment, platesOf(settings, units.weight), units.weight),
    units.weight,
  );
  const isWorking = ({ type }: LoggedSet) => type === 'normal' || type === 'failure';
  const canRaise =
    hasWeight &&
    onTick !== undefined &&
    more !== null &&
    !exercise.sets.some((set) => set.done && isWorking(set)) &&
    rows.some(({ set, hint }) => isWorking(set) && withHint(set, hint, units.weight).weight !== more);

  // What there is to warm up for: the first set that isn't a warm-up itself.
  const first = rows.find(({ set }) => set.type !== 'warmup');
  const working = first && !first.set.done ? withHint(first.set, first.hint, units.weight) : null;
  const workingUnit = working?.weightUnit ?? units.weight;
  const warmUps =
    hasWeight && working?.weight
      ? warmUpSets(working.weight, barIn(workingUnit), platesOf(settings, workingUnit), workingUnit)
      : [];

  /** The bar and the unit for the set that's being asked about. */
  const rowUnit = row?.set.weightUnit ?? units.weight;
  const rowBar = barIn(rowUnit);
  const plated = rowBar === null ? null : { bar: rowBar, unit: rowUnit };

  function openNote() {
    close();
    openPage({ pathname: '/workout-note', params: { of: holder, id: holderId, row: exercise.id } });
  }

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
      {(exercise.pinnedNote || exercise.notes) && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Changes the note"
          onPress={openNote}
          style={({ pressed }) => [styles.note, pressed && styles.pressed]}>
          {exercise.pinnedNote && (
            <View style={styles.pinned}>
              <Ionicons name="pin-outline" size={16} color={theme.quiet} />
              <Txt quiet style={styles.grow}>
                {exercise.pinnedNote}
              </Txt>
            </View>
          )}
          {exercise.notes && <Txt quiet>{exercise.notes}</Txt>}
        </Pressable>
      )}
      {isTall && lastSets.length > 0 && (
        <Txt quiet>
          Last time: {lastSets.map((set) => unbroken(showSet(exercise.tracking, set, units, true))).join(', ')}
        </Txt>
      )}
      {canRaise && (
        <Pressable
          accessibilityRole="button"
          onPress={() => save(({ db }) => raiseWeight(db, exercise.id, more, units.weight, range![0]))}
          style={({ pressed }) => [styles.pinned, styles.raise, pressed && styles.pressed]}>
          <Ionicons name="trending-up" size={20} color={theme.ink} />
          <Txt style={styles.grow}>
            {`You got every set to ${range![1]} last time. `}
            <Txt style={styles.raiseTo}>
              Go up to {showNumber(more, 2)} {units.weight}
            </Txt>
          </Txt>
        </Pressable>
      )}
      {rows.length > 0 && <SetHeadings {...kind} />}
      {rows.map((item) => (
        <SetRow
          key={item.set.id}
          {...kind}
          {...item}
          isRecord={beaten.has(item.set.id)}
          isNext={item.set.id === props.next}
          bar={item.set === toDo && settings.platesShown ? barIn(item.set.weightUnit ?? units.weight) : null}
          asksEffort={item.set.id === props.asked}
          onOptions={() => setAsking(item)}
          onTick={onTick}
        />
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
        {setFields[exercise.tracking].includes('reps') && (
          <RepRange range={range} onChange={(next) => save(({ db }) => setRange(db, holder, exercise.id, next))} />
        )}
        <Button
          look="outlined"
          icon="document-text-outline"
          label={exercise.notes || exercise.pinnedNote ? 'Change the note' : 'Add a note'}
          onPress={openNote}
        />
        {warmUps.length > 0 && (
          <View style={styles.warmUps}>
            <Button
              look="outlined"
              icon="flame-outline"
              label="Add warm-up sets"
              onPress={() => {
                save(({ db }) => addWarmUps(db, holder, exercise.id, warmUps, workingUnit));
                close();
              }}
            />
            <Txt quiet>
              {warmUps.map(({ weight, reps }) => unbroken(`${showNumber(weight, 2)} × ${reps}`)).join(', ')}
            </Txt>
          </View>
        )}
        <Button
          look="outlined"
          icon="swap-horizontal"
          label="Swap exercise"
          onPress={() => {
            close();
            openPage({ pathname: '/add-exercise', params: { holder, id: holderId, swap: exercise.id } });
          }}
        />
        {bar !== null && (
          <View style={styles.warmUps}>
            <Txt>The bar, in {units.weight}</Txt>
            <Choice
              options={bars[units.weight].map((weight) => ({ value: String(weight), label: String(weight) }))}
              value={String(bar)}
              onChange={(weight) =>
                save(({ db }) => setBar(db, exercise.exerciseId, convertWeight(Number(weight), units.weight, 'kg')))
              }
            />
          </View>
        )}
        <View style={styles.pair}>
          {(['up', 'down'] as const).map((direction) => (
            <View key={direction} style={styles.half}>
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
        {row?.set.done && hasEffort(settings.effort, exercise.tracking) && (
          <>
            <Txt kind="section" heading>
              {settings.effort === 'left' ? 'Reps you had left' : 'RPE'}
            </Txt>
            <Choice
              options={effortChoices[settings.effort].map(({ rpe, label }) => ({ value: String(rpe), label }))}
              value={String(row.set.rpe)}
              onChange={(rpe) => {
                const same = Number(rpe) === row.set.rpe;
                save(({ db }) => setEffort(db, row.set.id, same ? null : Number(rpe)));
                close();
              }}
            />
          </>
        )}
        {row && plated !== null && (
          <PlatePicture weight={withHint(row.set, row.hint, units.weight).weight ?? 0} {...plated} />
        )}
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
  // Under each other when large letters leave too little room.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  half: { flexGrow: 1 },
  note: { gap: 2, minHeight: 32, justifyContent: 'center', paddingBottom: 4 },
  pinned: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grow: { flex: 1 },
  raise: { minHeight: 48 },
  raiseTo: { fontWeight: '700', textDecorationLine: 'underline' },
  warmUps: { gap: 6 },
  pressed: { opacity: 0.6 },
});

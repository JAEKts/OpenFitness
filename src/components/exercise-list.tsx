import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';

import { Thumbnail } from '@/components/drawing';
import { NewExercise } from '@/components/new-exercise';
import { SearchBox, useTopOfList } from '@/components/search-box';
import { Sheet } from '@/components/sheet';
import { Button, CheckRow, Icon, Rule, Txt } from '@/components/ui';
import type { Exercise } from '@/db/exercises';
import { allExercises } from '@/db/exercises';
import { changeSettings } from '@/db/settings';
import { allEquipment, type Equipment, equipmentOf, equipmentText, readEquipment } from '@/lib/equipment';
import { searchExercises } from '@/lib/exercise-search';
import { isRow } from '@/lib/is-row';
import { type Group, groups, isIn } from '@/lib/muscles';
import { capital, unbroken } from '@/lib/text';
import { useListQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { gutter, useTheme } from '@/theme';

type Section = { title: string; data: Exercise[] };

/** By first letter. The few names that start with a number come last, under "#". */
function byLetter(exercises: Exercise[]): Section[] {
  const letters = new Map<string, Exercise[]>();
  const numbers: Exercise[] = [];
  for (const exercise of exercises) {
    const letter = exercise.name.charAt(0).toUpperCase();
    if (/[0-9]/.test(letter)) numbers.push(exercise);
    else if (letters.has(letter)) letters.get(letter)!.push(exercise);
    else letters.set(letter, [exercise]);
  }
  const sections = [...letters].map(([title, data]) => ({ title, data }));
  return numbers.length > 0 ? [...sections, { title: '#', data: numbers }] : sections;
}

type Props = {
  onPress: (exercise: Exercise) => void;
  /** Ids of ticked exercises, when picking some for a workout or template. */
  chosen?: string[];
  /** After someone made an exercise that wasn't in the list. */
  onMade: (id: string) => void;
};

/** Every exercise from A to Z, with a search and filters by muscle group and equipment. */
export function ExerciseList({ onPress, chosen, onMade }: Props) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [group, setGroup] = useState<Group | null>(null);
  const search = useDeferredValue(text.trim());
  const all = useListQuery(({ db }) => allExercises(db), []);
  const save = useSave();
  const { equipment } = useSettings();
  const [isAsking, setAsking] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const kinds = readEquipment(equipment);
  const list = useTopOfList(`${group} ${equipment} ${search}`);

  const sections = useMemo((): Section[] => {
    const have = readEquipment(equipment);
    const doable = have.length === 0 ? all : all.filter((exercise) => have.includes(equipmentOf(exercise)));
    const inGroup = group === null ? doable : doable.filter((exercise) => isIn(group, exercise));
    if (search !== '') return [{ title: '', data: searchExercises(inGroup, search) }];
    // Stretches would fill the list between the lifts, so they wait until you ask for them.
    const shown = group === null ? doable.filter((exercise) => exercise.kind !== 'stretch') : inGroup;
    const used = inGroup.filter((exercise) => exercise.timesUsed > 0);
    used.sort((a, b) => b.timesUsed - a.timesUsed);
    // The ones you do most are right at the top.
    const yours = used.length > 0 ? [{ title: 'You do most', data: used.slice(0, 12) }] : [];
    return [...yours, ...byLetter(shown)];
  }, [all, search, group, equipment]);

  function showAll() {
    save(({ db }) => changeSettings(db, { equipment: null }));
    setAsking(false);
  }
  function choose(kind: Equipment, on: boolean) {
    const next = allEquipment.filter((one) => (one === kind ? on : kinds.includes(one)));
    save(({ db }) => changeSettings(db, { equipment: next.length > 0 ? next.join() : null }));
  }

  const typed = text.trim();
  const exists = all.some((exercise) => exercise.name.toLowerCase() === typed.toLowerCase());
  const nothing = sections.every(({ data }) => data.length === 0);

  return (
    <View style={styles.page}>
      <View style={styles.sides}>
        <SearchBox label="Search exercises" value={text} onChange={setText} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.filter}
        contentContainerStyle={styles.chips}>
        <Chip label={equipmentText(kinds)} on={kinds.length > 0} opens onPress={() => setAsking(true)} />
        {groups.map((name) => (
          <Chip key={name} label={name} on={name === group} onPress={() => setGroup(name === group ? null : name)} />
        ))}
      </ScrollView>
      <SectionList
        ref={list}
        sections={sections}
        // An exercise can be in two places: with the ones you do most, and under its letter.
        keyExtractor={(exercise, index) => `${exercise.id} ${index}`}
        initialNumToRender={16}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Rule}
        renderSectionHeader={({ section }) =>
          section.title === '' ? null : (
            <Txt kind="small" quiet heading style={[styles.letter, { backgroundColor: theme.ground }]}>
              {section.title}
            </Txt>
          )
        }
        renderItem={({ item }) =>
          isRow(item) ? <ExerciseRow exercise={item} chosen={chosen?.includes(item.id)} onPress={onPress} /> : null
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {nothing && (
              <Txt quiet>
                {typed === '' ? 'Nothing in the list fits that.' : `Nothing in the list matches “${typed}”.`}
              </Txt>
            )}
            {kinds.length > 0 && (
              <Button look="plain" label="Show exercises with other equipment too" onPress={showAll} />
            )}
            {typed !== '' && !exists && (
              <Button
                look="outlined"
                icon="add"
                label={`Create “${capital(typed)}”`}
                onPress={() => setCreating(capital(typed))}
              />
            )}
          </View>
        }
      />
      <Sheet
        open={isAsking}
        onClose={() => setAsking(false)}
        title="Equipment"
        text="Tick what you have, and the list only shows what you can do with it.">
        <View>
          {allEquipment.map((kind) => (
            <CheckRow key={kind} label={kind} checked={kinds.includes(kind)} onChange={(on) => choose(kind, on)} />
          ))}
        </View>
        {kinds.length > 0 && <Button look="outlined" label="Show everything" onPress={showAll} />}
      </Sheet>
      <NewExercise
        name={creating}
        onClose={() => setCreating(null)}
        onMade={(id) => {
          setCreating(null);
          onMade(id);
        }}
      />
    </View>
  );
}

type ChipProps = { label: string; on: boolean; opens?: boolean; onPress: () => void };

/** Narrows the list down. `opens` is for one with more to choose from. */
function Chip({ label, on, opens = false, onPress }: ChipProps) {
  const theme = useTheme();
  const colour = on ? theme.ground : theme.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={opens && on ? `Equipment, ${label}` : label}
      aria-selected={on}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: on ? theme.ink : theme.edge, backgroundColor: on ? theme.ink : 'transparent' },
      ]}>
      <Text maxFontSizeMultiplier={1.4} style={[styles.chipLabel, { color: colour }]}>
        {label}
      </Text>
      {opens && <Icon name="chevron-down" size={16} color={colour} />}
    </Pressable>
  );
}

type RowProps = { exercise: Exercise; chosen: boolean | undefined; onPress: (exercise: Exercise) => void };

function ExerciseRow({ exercise, chosen, onPress }: RowProps) {
  const theme = useTheme();
  const { name, muscles, kind, timesUsed } = exercise;
  const times = timesUsed === 0 ? null : unbroken(timesUsed === 1 ? '1 workout' : `${timesUsed} workouts`);
  const about = [capital(muscles ?? (kind === 'strength' ? 'Your own exercise' : kind)), times]
    .filter(Boolean)
    .join('. ');
  return (
    <Pressable
      accessibilityRole={chosen === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={`${name}, ${about}`}
      aria-checked={chosen}
      onPress={() => onPress(exercise)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Thumbnail exerciseId={exercise.id} name={name} />
      <View style={styles.name}>
        <Txt>{name}</Txt>
        <Txt kind="small" quiet>
          {about}
        </Txt>
      </View>
      {chosen !== undefined && (
        <Icon
          name={chosen ? 'checkmark-circle' : 'add-circle-outline'}
          size={26}
          color={chosen ? theme.ink : theme.quiet}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  sides: { paddingHorizontal: gutter },
  filter: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: 8, paddingHorizontal: gutter, paddingBottom: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  chipLabel: { fontSize: 15, fontWeight: '600' },
  list: { paddingHorizontal: gutter, paddingBottom: 48 },
  letter: { paddingTop: 10, paddingBottom: 4, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 },
  name: { flex: 1 },
  footer: { gap: 12, paddingTop: 20 },
  pressed: { opacity: 0.6 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';

import { SearchBox, useTopOfList } from '@/components/search-box';
import { Rule, Txt } from '@/components/ui';
import type { Exercise } from '@/db/exercises';
import { allExercises } from '@/db/exercises';
import { searchExercises } from '@/lib/exercise-search';
import { isRow } from '@/lib/is-row';
import { type Group, groups, isIn } from '@/lib/muscles';
import { capital } from '@/lib/text';
import { useListQuery } from '@/state/database';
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
  /** Goes at the end of the list, with what's typed and whether an exercise already has that name. */
  footer?: (typed: string, exists: boolean, found: number) => ReactNode;
};

/** Every exercise from A to Z, with a search and a filter by muscle group. */
export function ExerciseList({ onPress, chosen, footer }: Props) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [group, setGroup] = useState<Group | null>(null);
  const search = useDeferredValue(text.trim());
  const all = useListQuery(({ db }) => allExercises(db), []);
  const list = useTopOfList(`${group} ${search}`);

  const sections = useMemo((): Section[] => {
    const inGroup = group === null ? all : all.filter((exercise) => isIn(group, exercise));
    if (search !== '') return [{ title: '', data: searchExercises(inGroup, search) }];
    // Stretches would fill the list between the lifts, so they wait until you ask for them.
    const shown = group === null ? all.filter((exercise) => exercise.kind !== 'stretch') : inGroup;
    const used = inGroup.filter((exercise) => exercise.timesUsed > 0);
    used.sort((a, b) => b.timesUsed - a.timesUsed);
    // The ones you do most are right at the top.
    const yours = used.length > 0 ? [{ title: 'You do most', data: used.slice(0, 12) }] : [];
    return [...yours, ...byLetter(shown)];
  }, [all, search, group]);

  const typed = text.trim();
  const exists = all.some((exercise) => exercise.name.toLowerCase() === typed.toLowerCase());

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
        {groups.map((name) => {
          const on = name === group;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              aria-selected={on}
              onPress={() => setGroup(on ? null : name)}
              style={[
                styles.chip,
                { borderColor: on ? theme.ink : theme.edge, backgroundColor: on ? theme.ink : 'transparent' },
              ]}>
              <Text maxFontSizeMultiplier={1.4} style={[styles.chipLabel, { color: on ? theme.ground : theme.ink }]}>
                {name}
              </Text>
            </Pressable>
          );
        })}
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
            {footer?.(
              typed,
              exists,
              sections.reduce((n, { data }) => n + data.length, 0),
            )}
          </View>
        }
      />
    </View>
  );
}

type RowProps = { exercise: Exercise; chosen: boolean | undefined; onPress: (exercise: Exercise) => void };

function ExerciseRow({ exercise, chosen, onPress }: RowProps) {
  const theme = useTheme();
  const { name, muscles, kind, timesUsed } = exercise;
  const about = capital(muscles ?? (kind === 'strength' ? 'Your own exercise' : kind));
  const times = timesUsed === 0 ? null : timesUsed === 1 ? '1 workout' : `${timesUsed} workouts`;
  return (
    <Pressable
      accessibilityRole={chosen === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={[name, about, times].filter(Boolean).join(', ')}
      aria-checked={chosen}
      onPress={() => onPress(exercise)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.name}>
        <Txt>{name}</Txt>
        <Txt kind="small" quiet>
          {about}
        </Txt>
      </View>
      {times && (
        <Txt kind="small" quiet>
          {times}
        </Txt>
      )}
      {chosen !== undefined && (
        <Ionicons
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
  chip: { minHeight: 48, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, justifyContent: 'center' },
  chipLabel: { fontSize: 15, fontWeight: '600' },
  list: { paddingHorizontal: gutter, paddingBottom: 48 },
  letter: { paddingTop: 10, paddingBottom: 4, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 },
  name: { flex: 1 },
  footer: { paddingTop: 20 },
  pressed: { opacity: 0.6 },
});

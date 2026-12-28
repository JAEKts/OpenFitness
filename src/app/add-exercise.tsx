import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { SearchBox } from '@/components/search-box';
import { Sheet } from '@/components/sheet';
import { Button, Header, Page, Rule, Txt } from '@/components/ui';
import { addExercise, allExercises, createExercise, type Exercise } from '@/db/workouts';
import { searchExercises } from '@/lib/exercise-search';
import { type Tracking, trackingLabel } from '@/lib/tracking';
import { useQuery, useSave } from '@/state/database';
import { gutter } from '@/theme';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const detail = ({ equipment, muscles }: Exercise) =>
  capital([equipment === 'other' ? null : equipment, muscles].filter(Boolean).join(', '));

export default function AddExercise() {
  const { workout } = useLocalSearchParams<{ workout: string }>();
  const save = useSave();
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const search = useDeferredValue(text);
  const all = useQuery(({ db }) => allExercises(db), []);
  const found = useMemo(() => searchExercises(all, search), [all, search]);
  const typed = text.trim();
  const exists = all.some((exercise) => exercise.name.toLowerCase() === typed.toLowerCase());

  function choose(exerciseId: string) {
    save(({ db }) => addExercise(db, workout, exerciseId));
    router.back();
  }

  function create(tracking: Tracking) {
    setCreating(false);
    save(({ db }) => addExercise(db, workout, createExercise(db, capital(typed), tracking)));
    router.back();
  }

  return (
    <Page
      scroll={false}
      header={
        <>
          <Header back title="Add exercise" />
          <SearchBox label="Search exercises" value={text} onChange={setText} />
        </>
      }>
      <FlatList
        data={found}
        keyExtractor={(exercise) => exercise.id}
        initialNumToRender={14}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Rule}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => choose(item.id)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Txt>{item.name}</Txt>
            <Txt kind="small" quiet>
              {detail(item)}
            </Txt>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={styles.own}>
            {typed !== '' && found.length === 0 && <Txt quiet>Nothing in the list matches “{typed}”.</Txt>}
            {typed !== '' && !exists && (
              <Button
                look="outlined"
                icon="add"
                label={`Create “${capital(typed)}”`}
                onPress={() => setCreating(true)}
              />
            )}
          </View>
        }
      />
      <Sheet open={creating} onClose={() => setCreating(false)} title={`What do you log for ${capital(typed)}?`}>
        {(Object.keys(trackingLabel) as Tracking[]).map((tracking) => (
          <Button key={tracking} look="outlined" label={trackingLabel[tracking]} onPress={() => create(tracking)} />
        ))}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: gutter, paddingBottom: 48 },
  row: { minHeight: 56, paddingVertical: 8, justifyContent: 'center' },
  own: { gap: 12, paddingTop: 20 },
  pressed: { opacity: 0.6 },
});

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Header, Page, Txt } from '@/components/ui';
import { createTemplate, getTemplate, getTemplates, renameTemplate, templateFromWorkout } from '@/db/templates';
import { getWorkout, renameWorkout } from '@/db/workouts';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';
import { useTheme } from '@/theme';

/** What gets the name. `id` is the workout or template, except for a new template. */
type Params = { of: 'new-template' | 'template-from' | 'template' | 'workout'; id?: string };

const words = {
  'new-template': { title: 'New template', button: 'Create template' },
  'template-from': { title: 'Save as template', button: 'Save template' },
  template: { title: 'Rename template', button: 'Save' },
  workout: { title: 'Rename workout', button: 'Save' },
};

export default function Name() {
  const { of, id = '' } = useLocalSearchParams<Params>();
  const theme = useTheme();
  const save = useSave();
  const { start, taken } = useQuery(
    ({ db }) => ({
      start:
        (of === 'template' ? getTemplate(db, id)?.name : of === 'new-template' ? '' : getWorkout(db, id)?.name) ?? '',
      taken: getTemplates(db)
        .filter((template) => template.id !== id)
        .map((template) => template.name.toLowerCase()),
    }),
    [of, id],
  );
  const [text, setText] = useState(start);
  const name = text.trim();
  const clash = of !== 'workout' && taken.includes(name.toLowerCase());

  function confirm() {
    if (name === '' || clash) return;
    if (of === 'workout') save(({ db }) => renameWorkout(db, id, name));
    if (of === 'template') save(({ db }) => renameTemplate(db, id, name));
    if (of === 'workout' || of === 'template') {
      goBack();
      return;
    }
    const template = save(({ db }) =>
      of === 'new-template' ? createTemplate(db, name) : templateFromWorkout(db, id, name),
    );
    router.replace({ pathname: '/template/[id]', params: { id: template } });
  }

  return (
    <Page header={<Header back title={words[of].title} />}>
      <View style={styles.content}>
        <TextInput
          accessibilityLabel="Name"
          value={text}
          onChangeText={setText}
          onSubmitEditing={confirm}
          placeholder={of === 'workout' ? 'Name' : 'Such as Push, Pull or Legs'}
          placeholderTextColor={theme.quiet}
          autoFocus
          selectTextOnFocus
          autoCapitalize="sentences"
          returnKeyType="done"
          maxLength={60}
          style={[styles.box, { color: theme.ink, backgroundColor: theme.field, borderColor: theme.line }]}
        />
        {clash && <Txt quiet>You already have a template with this name.</Txt>}
        <Button label={words[of].button} disabled={name === '' || clash} onPress={confirm} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 8 },
  box: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, borderWidth: 1, borderRadius: 10 },
});

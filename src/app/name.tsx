import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TextBox } from '@/components/text-box';
import { Button, Header, Page, Txt } from '@/components/ui';
import { createRecipe, getRecipe, renameRecipe } from '@/db/recipes';
import { createTemplate, getTemplate, getTemplates, renameTemplate, templateFromWorkout } from '@/db/templates';
import { getWorkout, renameWorkout } from '@/db/workouts';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';

/** What gets the name. `id` is the workout, template or recipe, except for a new one. */
type Params = {
  of: 'new-template' | 'template-from' | 'template' | 'workout' | 'new-recipe' | 'recipe';
  id?: string;
};

const words = {
  'new-template': { title: 'New template', button: 'Create template' },
  'template-from': { title: 'Save as template', button: 'Save template' },
  template: { title: 'Rename template', button: 'Save' },
  workout: { title: 'Rename workout', button: 'Save' },
  'new-recipe': { title: 'New recipe', button: 'Create recipe' },
  recipe: { title: 'Rename recipe', button: 'Save' },
};
const examples = { template: 'Such as Push, Pull or Legs', recipe: 'Such as Chili or Overnight oats', workout: 'Name' };

export default function Name() {
  const { of, id = '' } = useLocalSearchParams<Params>();
  const save = useSave();
  const isNew = of.startsWith('new-');
  const kind = of.includes('template') ? 'template' : of === 'workout' ? 'workout' : 'recipe';
  const { start, taken } = useQuery(
    ({ db }) => ({
      start:
        (isNew ? '' : (of === 'recipe' ? getRecipe : of === 'template' ? getTemplate : getWorkout)(db, id)?.name) ?? '',
      taken: getTemplates(db)
        .filter((template) => template.id !== id)
        .map((template) => template.name.toLowerCase()),
    }),
    [of, id],
  );
  const [text, setText] = useState(start);
  const name = text.trim();
  const clash = kind === 'template' && taken.includes(name.toLowerCase());

  function confirm() {
    if (name === '' || clash) return;
    if (of === kind) {
      const rename = { workout: renameWorkout, template: renameTemplate, recipe: renameRecipe }[kind];
      save(({ db }) => rename(db, id, name));
      goBack();
      return;
    }
    if (of === 'new-recipe') {
      const recipe = save(({ db }) => createRecipe(db, name));
      router.replace({ pathname: '/recipe/[id]', params: { id: recipe } });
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
        <TextBox
          label="Name"
          value={text}
          onChange={setText}
          onSubmitEditing={confirm}
          placeholder={examples[kind]}
          autoFocus
          selectTextOnFocus
          autoCapitalize="sentences"
          maxLength={60}
          style={styles.box}
        />
        {clash && <Txt quiet>You already have a template with this name.</Txt>}
        <Button label={words[of].button} disabled={name === '' || clash} onPress={confirm} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 8 },
  box: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, borderRadius: 10 },
});

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TextBox } from '@/components/text-box';
import { Button, Header, Page, Txt } from '@/components/ui';
import { addFolder, getFolders, putInFolder, renameFolder } from '@/db/folders';
import { addMeal, getMeals, renameMeal } from '@/db/meals';
import { createRecipe, getRecipe, renameRecipe, saveTogether } from '@/db/recipes';
import { createTemplate, getTemplate, getTemplates, renameTemplate, templateFromWorkout } from '@/db/templates';
import { getWorkout, renameWorkout } from '@/db/workouts';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

/**
 * What gets the name. `id` is the workout, template, folder, recipe or meal, except for a new one: there it's the
 * folder for a new template, or the template for a new folder, if there is one. For foods to log `together`, it's
 * their entries in the diary, with commas in between.
 */
type Params = {
  of:
    | 'new-template'
    | 'template-from'
    | 'template'
    | 'workout'
    | 'new-folder'
    | 'folder'
    | 'new-recipe'
    | 'recipe'
    | 'new-meal'
    | 'meal'
    | 'together';
  id?: string;
};

const words = {
  'new-template': { title: 'New template', button: 'Create template' },
  'template-from': { title: 'Save as template', button: 'Save template' },
  template: { title: 'Rename template', button: 'Save' },
  workout: { title: 'Rename workout', button: 'Save' },
  'new-folder': { title: 'New folder', button: 'Create folder' },
  folder: { title: 'Rename folder', button: 'Save' },
  'new-recipe': { title: 'New recipe', button: 'Create recipe' },
  recipe: { title: 'Rename recipe', button: 'Save' },
  'new-meal': { title: 'New meal', button: 'Add meal' },
  meal: { title: 'Rename meal', button: 'Save' },
  together: { title: 'Save these foods', button: 'Save' },
};
const examples = {
  template: 'Such as Push, Pull or Legs',
  recipe: 'Such as Chili or Overnight oats',
  workout: 'Name',
  folder: 'Such as Winter plan',
  meal: 'Such as After training',
  together: 'Such as Usual breakfast',
};
type Kind = keyof typeof examples;

export default function Name() {
  const { of: asked, id = '' } = useLocalSearchParams<Params>();
  const of = asked in words ? asked : 'new-template'; // a link from outside can say anything
  const save = useSave();
  const isNew = of.startsWith('new-');
  const kind: Kind = of.includes('template') ? 'template' : (of.replace('new-', '') as Kind);
  const { start, taken } = useQuery(
    ({ db }) => {
      const meals = getMeals(db);
      const folders = getFolders(db);
      const find = {
        workout: () => getWorkout(db, id),
        template: () => getTemplate(db, id),
        folder: () => folders.find((folder) => folder.id === id),
        recipe: () => getRecipe(db, id),
        meal: () => meals.find((meal) => meal.id === id),
        together: () => null,
      }[kind];
      const others = { template: getTemplates(db), meal: meals, folder: folders }[kind as string] ?? [];
      return {
        start: (isNew ? '' : (of === 'template-from' ? getWorkout(db, id) : find())?.name) ?? '',
        taken: others.filter((other) => other.id !== id).map((other) => other.name.toLowerCase()),
      };
    },
    [of, id],
  );
  const [text, setText] = useState(start);
  const name = text.trim();
  const clash = taken.includes(name.toLowerCase());

  function confirm() {
    if (name === '' || clash) return;
    if (kind === 'together') {
      save(({ db }) => saveTogether(db, name, id.split(',')));
      say(`Saved ${name}. It’s in Food, with your recipes.`);
      goBack();
      return;
    }
    if (of === kind) {
      const rename = {
        workout: renameWorkout,
        template: renameTemplate,
        folder: renameFolder,
        recipe: renameRecipe,
        meal: renameMeal,
      }[kind];
      save(({ db }) => rename(db, id, name));
      goBack();
      return;
    }
    if (of === 'new-folder') {
      save(({ db }) => {
        const folder = addFolder(db, name);
        if (id) putInFolder(db, id, folder);
      });
      goBack();
      return;
    }
    if (of === 'new-meal') {
      save(({ db }) => addMeal(db, name));
      goBack();
      return;
    }
    if (of === 'new-recipe') {
      const recipe = save(({ db }) => createRecipe(db, name));
      router.replace({ pathname: '/recipe/[id]', params: { id: recipe } });
      return;
    }
    const template = save(({ db }) =>
      of === 'new-template' ? createTemplate(db, name, id || null) : templateFromWorkout(db, id, name),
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
        {clash && <Txt quiet>You already have a {kind} with this name.</Txt>}
        {kind === 'together' && <Txt quiet>Then you can log them together with one tap.</Txt>}
        <Button label={words[of].button} disabled={name === '' || clash} onPress={confirm} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 8 },
  box: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, borderRadius: 10 },
});

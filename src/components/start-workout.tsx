import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { Sheet } from '@/components/sheet';
import { Button, IconButton, LinkRow, Rule, Txt } from '@/components/ui';
import { getFolders, moveFolder, openFolder, removeFolder } from '@/db/folders';
import { getUnits } from '@/db/profile';
import { getExercises, type LoggedExercise } from '@/db/sets';
import { getTemplates, type Template } from '@/db/templates';
import { currentWorkout, hasWorkouts, type StartFrom, startWorkout } from '@/db/workouts';
import { dayLabel, today, workoutName } from '@/lib/dates';
import { openPage } from '@/lib/open-page';
import { rangeText } from '@/lib/progression';
import { bestSet, showSet } from '@/lib/set-summary';
import { blocksOf } from '@/lib/supersets';
import { useListQuery, useSave } from '@/state/database';
import { gutter, isLarge, useTheme, useZoom } from '@/theme';

const open = (id: string) => openPage({ pathname: '/workout/[id]', params: { id } });

type Plan = Template & { exercises: LoggedExercise[] };

/** The start of a workout: carry on with the one that's running, pick a template, or start empty. */
export function StartWorkout() {
  const theme = useTheme();
  const save = useSave();
  const [chosen, setChosen] = useState<Plan | null>(null);
  /** The folder there's a question about. */
  const [folder, setFolder] = useState<{ id: string; asks: 'options' | 'delete' } | null>(null);
  const { running, templates, folders, units, isNew } = useListQuery(({ db }) => {
    const list = getTemplates(db).map((template) => ({
      ...template,
      exercises: getExercises(db, 'template', template.id),
    }));
    return {
      running: currentWorkout(db),
      templates: list,
      folders: getFolders(db),
      units: getUnits(db),
      isNew: list.length === 0 && !hasWorkouts(db),
    };
  }, []);

  const start = (name: string, from?: StartFrom) => open(save(({ db }) => startWorkout(db, today(), name, from)));
  const newTemplate = (folderId?: string) =>
    openPage({ pathname: '/name', params: { of: 'new-template', id: folderId } });
  const loose = templates.filter(({ folderId }) => folderId === null);
  const opened = folders.find(({ id }) => id === folder?.id);
  const full = templates.filter(({ folderId }) => folderId === opened?.id);
  const close = () => setFolder(null);

  function remove(everything: boolean) {
    if (!opened) return;
    save(({ db }) => removeFolder(db, opened.id, everything));
    close();
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {running ? (
        <>
          <View style={styles.line}>
            <Txt kind="section" heading style={styles.grow}>
              {running.name}
            </Txt>
            <Elapsed since={running.startedAt} />
          </View>
          <Button label="Continue workout" onPress={() => open(running.id)} />
        </>
      ) : (
        <Button
          look={templates.length === 0 ? 'filled' : 'outlined'}
          label="Start an empty workout"
          onPress={() => start(workoutName(new Date()))}
        />
      )}

      <View style={[styles.line, styles.heading]}>
        <Txt kind="section" heading style={styles.grow}>
          Templates
        </Txt>
        {templates.length > 0 && <Button look="plain" icon="add" label="New template" onPress={() => newTemplate()} />}
      </View>
      {templates.length === 0 && (
        <>
          <Txt quiet>
            A template holds the exercises, weights and reps of a workout you repeat, such as Push or Pull, so you can
            start it with one tap.
          </Txt>
          <Button look="outlined" icon="add" label="New template" onPress={() => newTemplate()} />
          {isNew && (
            <Button look="outlined" label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
          )}
        </>
      )}
      <View>
        {loose.map((template) => (
          <TemplateRow key={template.id} template={template} onPress={() => setChosen(template)} />
        ))}
        {folders.map((folder) => {
          const inside = templates.filter(({ folderId }) => folderId === folder.id);
          return (
            <View key={folder.id}>
              <View style={styles.line}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: folder.isOpen }}
                  accessibilityLabel={`${folder.name}, ${count(inside.length)}`}
                  onPress={() => save(({ db }) => openFolder(db, folder.id, !folder.isOpen))}
                  style={({ pressed }) => [styles.folder, pressed && styles.pressed]}>
                  <Ionicons name={folder.isOpen ? 'chevron-down' : 'chevron-forward'} size={20} color={theme.quiet} />
                  <Txt kind="section" style={styles.shrink}>
                    {folder.name}
                  </Txt>
                  {!folder.isOpen && <Txt quiet>{count(inside.length)}</Txt>}
                </Pressable>
                <IconButton
                  label={`${folder.name} options`}
                  icon="ellipsis-horizontal"
                  onPress={() => setFolder({ id: folder.id, asks: 'options' })}
                />
              </View>
              <Rule />
              {folder.isOpen &&
                inside.map((template) => (
                  <TemplateRow key={template.id} template={template} onPress={() => setChosen(template)} />
                ))}
            </View>
          );
        })}
        <LinkRow label="Programs" detail="Whole plans for a week, ready to use" onPress={() => openPage('/programs')} />
      </View>

      <Sheet open={chosen !== null} onClose={() => setChosen(null)} title={chosen?.name ?? ''}>
        <View style={styles.plan}>
          {blocksOf(chosen?.exercises ?? []).map((block) => (
            <View key={block[0]!.id} style={block.length > 1 && [styles.superset, { borderColor: theme.ink }]}>
              {block.map(({ id, name, tracking, sets, range }) => (
                <View key={id} style={styles.line}>
                  <Txt style={styles.grow}>
                    {sets.length} × {name}
                  </Txt>
                  <Txt quiet style={styles.number}>
                    {range
                      ? `${rangeText(range)} reps`
                      : sets[0]
                        ? showSet(tracking, bestSet(tracking, sets)!, units)
                        : ''}
                  </Txt>
                </View>
              ))}
            </View>
          ))}
          {chosen?.exercises.length === 0 && <Txt quiet>Add exercises to this template first.</Txt>}
        </View>
        {running && <Txt quiet>Finish {running.name} before you start another workout.</Txt>}
        <Button
          label="Start workout"
          disabled={running !== null || chosen?.exercises.length === 0}
          onPress={() => {
            if (!chosen) return;
            setChosen(null);
            start(chosen.name, { holder: 'template', id: chosen.id });
          }}
        />
        <Button
          look="outlined"
          label="Edit template"
          onPress={() => {
            if (!chosen) return;
            setChosen(null);
            openPage({ pathname: '/template/[id]', params: { id: chosen.id } });
          }}
        />
      </Sheet>
      <Sheet open={folder?.asks === 'options'} onClose={close} title={opened?.name ?? ''}>
        <Button
          look="outlined"
          icon="add"
          label="New template in here"
          onPress={() => {
            close();
            newTemplate(opened?.id);
          }}
        />
        <Button
          look="outlined"
          label="Rename"
          onPress={() => {
            close();
            if (opened) openPage({ pathname: '/name', params: { of: 'folder', id: opened.id } });
          }}
        />
        {folders.length > 1 && (
          <View style={styles.pair}>
            {(['up', 'down'] as const).map((direction) => (
              <View key={direction} style={styles.half}>
                <Button
                  look="outlined"
                  icon={direction === 'up' ? 'arrow-up' : 'arrow-down'}
                  label={direction === 'up' ? 'Move up' : 'Move down'}
                  disabled={opened === folders.at(direction === 'up' ? 0 : -1)}
                  onPress={() => opened && save(({ db }) => moveFolder(db, opened.id, direction))}
                />
              </View>
            ))}
          </View>
        )}
        <Button
          look="outlined"
          icon="trash-outline"
          label="Delete folder"
          onPress={() => (full.length > 0 ? setFolder({ id: opened!.id, asks: 'delete' }) : remove(false))}
        />
      </Sheet>
      <Sheet
        open={folder?.asks === 'delete'}
        onClose={close}
        title={`Delete ${opened?.name}?`}
        text="Workouts you’ve already done stay in your history either way.">
        <Button label="Keep its templates" onPress={() => remove(false)} />
        <Button
          look="outlined"
          icon="trash-outline"
          label={full.length === 1 ? 'Delete its template too' : `Delete its ${full.length} templates too`}
          onPress={() => remove(true)}
        />
      </Sheet>
    </ScrollView>
  );
}

const count = (templates: number) => (templates === 1 ? '1 template' : `${templates} templates`);

function TemplateRow({ template, onPress }: { template: Plan; onPress: () => void }) {
  const zoom = useZoom();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.template, pressed && styles.pressed]}>
        <View style={styles.line}>
          <Txt style={[styles.grow, styles.name]}>{template.name}</Txt>
          <Txt kind="small" quiet>
            {template.lastDay ? dayLabel(template.lastDay) : 'Not done yet'}
          </Txt>
        </View>
        <Txt kind="small" quiet numberOfLines={isLarge(zoom) ? undefined : 2}>
          {template.exercises.map(({ name }) => name).join(', ') || 'No exercises yet'}
        </Txt>
      </Pressable>
      <Rule />
    </>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: gutter, paddingBottom: 48 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  heading: { minHeight: 44, paddingTop: 8 },
  folder: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  shrink: { flexShrink: 1 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  half: { flexGrow: 1 },
  template: { minHeight: 64, paddingVertical: 12, gap: 3 },
  name: { fontWeight: '700' },
  plan: { gap: 8, paddingBottom: 8 },
  number: { fontVariant: ['tabular-nums'] },
  superset: { gap: 8, borderLeftWidth: 3, paddingLeft: 10 },
  pressed: { opacity: 0.6 },
});

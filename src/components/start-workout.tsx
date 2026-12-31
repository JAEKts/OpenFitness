import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { Sheet } from '@/components/sheet';
import { Button, Rule, Txt } from '@/components/ui';
import { getWeightUnit } from '@/db/profile';
import { getExercises, type LoggedExercise } from '@/db/sets';
import { getTemplates, type Template } from '@/db/templates';
import { currentWorkout, hasWorkouts, type StartFrom, startWorkout } from '@/db/workouts';
import { dayLabel, today, workoutName } from '@/lib/dates';
import { openPage } from '@/lib/open-page';
import { bestSet, showSet } from '@/lib/set-summary';
import { blocksOf } from '@/lib/supersets';
import { useListQuery, useSave } from '@/state/database';
import { gutter, isLarge, useTheme, useZoom } from '@/theme';

const open = (id: string) => openPage({ pathname: '/workout/[id]', params: { id } });

type Plan = Template & { exercises: LoggedExercise[] };

/** The start of a workout: carry on with the one that's running, pick a template, or start empty. */
export function StartWorkout() {
  const theme = useTheme();
  const zoom = useZoom();
  const save = useSave();
  const [chosen, setChosen] = useState<Plan | null>(null);
  const { running, templates, unit, isNew } = useListQuery(({ db }) => {
    const list = getTemplates(db).map((template) => ({
      ...template,
      exercises: getExercises(db, 'template', template.id),
    }));
    return {
      running: currentWorkout(db),
      templates: list,
      unit: getWeightUnit(db),
      isNew: list.length === 0 && !hasWorkouts(db),
    };
  }, []);

  const start = (name: string, from?: StartFrom) => open(save(({ db }) => startWorkout(db, today(), name, from)));
  const newTemplate = () => openPage({ pathname: '/name', params: { of: 'new-template' } });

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
        {templates.length > 0 && <Button look="plain" icon="add" label="New template" onPress={newTemplate} />}
      </View>
      {templates.length === 0 && (
        <>
          <Txt quiet>
            A template holds the exercises, weights and reps of a workout you repeat, such as Push or Pull, so you can
            start it with one tap.
          </Txt>
          <Button look="outlined" icon="add" label="New template" onPress={newTemplate} />
          {isNew && (
            <Button look="outlined" label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
          )}
        </>
      )}
      <View>
        {templates.map((template) => (
          <View key={template.id}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setChosen(template)}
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
          </View>
        ))}
      </View>

      <Sheet open={chosen !== null} onClose={() => setChosen(null)} title={chosen?.name ?? ''}>
        <View style={styles.plan}>
          {blocksOf(chosen?.exercises ?? []).map((block) => (
            <View key={block[0]!.id} style={block.length > 1 && [styles.superset, { borderColor: theme.ink }]}>
              {block.map(({ id, name, tracking, sets }) => (
                <View key={id} style={styles.line}>
                  <Txt style={styles.grow}>
                    {sets.length} × {name}
                  </Txt>
                  <Txt quiet style={styles.number}>
                    {sets[0] ? showSet(tracking, bestSet(tracking, sets)!, unit) : ''}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: gutter, paddingBottom: 48 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  heading: { minHeight: 44, paddingTop: 8 },
  template: { minHeight: 64, paddingVertical: 12, gap: 3 },
  name: { fontWeight: '700' },
  plan: { gap: 8, paddingBottom: 8 },
  number: { fontVariant: ['tabular-nums'] },
  superset: { gap: 8, borderLeftWidth: 3, paddingLeft: 10 },
  pressed: { opacity: 0.6 },
});

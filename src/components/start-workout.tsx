import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { FolderMenu } from '@/components/folder-menu';
import { MenuRow } from '@/components/menu-row';
import { SearchBox } from '@/components/search-box';
import { Sheet } from '@/components/sheet';
import { type Plan, TemplateSheet } from '@/components/template-sheet';
import { Big, Button, Icon, IconButton, LinkRow, Rule, Txt } from '@/components/ui';
import { getFolders, openFolder } from '@/db/folders';
import { getUnits } from '@/db/profile';
import { getExercises } from '@/db/sets';
import { getTemplates } from '@/db/templates';
import { currentWorkout, hasWorkouts, lastOf, type StartFrom, startWorkout } from '@/db/workouts';
import { dayInText, dayLabel, duration, today, workoutName } from '@/lib/dates';
import { nextUp } from '@/lib/next-up';
import { openPage } from '@/lib/open-page';
import { firstFew, plain, shortName } from '@/lib/text';
import { useListQuery, useSave } from '@/state/database';
import { gutter, useTheme } from '@/theme';

const open = (id: string) => openPage({ pathname: '/workout/[id]', params: { id } });
/** From here on, a search is quicker than looking. */
const many = 6;

/** The start of a workout: carry on with the one that's running, do the next one, or pick another. */
export function StartWorkout() {
  const theme = useTheme();
  const save = useSave();
  const [chosen, setChosen] = useState<Plan | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [isAdding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const { running, templates, folders, next, last, units, isNew } = useListQuery(({ db }) => {
    const list: Plan[] = getTemplates(db).map((template) => ({
      ...template,
      exercises: getExercises(db, 'template', template.id),
    }));
    const running = currentWorkout(db);
    const next = running
      ? null
      : nextUp(
          list.filter(({ exercises }) => exercises.length > 0),
          today(),
        );
    return {
      running,
      templates: list,
      folders: getFolders(db),
      next,
      last: next && lastOf(db, next.id, next.name),
      units: getUnits(db),
      isNew: list.length === 0 && !hasWorkouts(db),
    };
  }, []);

  const start = (name: string, from?: StartFrom) => open(save(({ db }) => startWorkout(db, today(), name, from)));
  const startFrom = ({ id, name }: Plan) => {
    setChosen(null);
    start(name, { holder: 'template', id });
  };
  const took = last && duration(last.startedAt, last.finishedAt ?? last.startedAt);
  const place = folders.findIndex(({ id }) => id === folderId);
  const words = templates.length > many ? plain(text).split(' ').filter(Boolean) : [];
  const found = templates.filter(({ name, exercises }) => {
    const all = ` ${plain([name, ...exercises.map((one) => one.name)].join(' '))}`;
    return words.every((word) => all.includes(` ${word}`));
  });
  const row = (template: Plan) => <TemplateRow key={template.id} plan={template} onPress={() => setChosen(template)} />;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      {running ? (
        <View style={styles.top}>
          <View style={styles.line}>
            <Txt kind="small" quiet style={styles.grow}>
              Going on now
            </Txt>
            <Elapsed since={running.startedAt} />
          </View>
          <Big size={26} accessibilityRole="header">
            {running.name}
          </Big>
          <Button label="Continue workout" onPress={() => open(running.id)} />
        </View>
      ) : next ? (
        <View style={styles.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Shows what’s in it"
            onPress={() => setChosen(next)}
            style={({ pressed }) => [styles.next, pressed && styles.pressed]}>
            <Txt kind="small" quiet>
              Next up
            </Txt>
            <Big size={26}>{next.name}</Big>
            <Txt quiet>
              {last
                ? `Last time ${[dayInText(last.day), took].filter(Boolean).join(', ')}`
                : 'You haven’t done this one yet'}
            </Txt>
          </Pressable>
          <Button label={`Start ${next.name}`} onPress={() => startFrom(next)} />
          <Button look="plain" label="Start an empty workout" onPress={() => start(workoutName(new Date()))} />
        </View>
      ) : (
        <View style={styles.top}>
          <Button
            look={templates.length === 0 ? 'filled' : 'outlined'}
            label="Start an empty workout"
            onPress={() => start(workoutName(new Date()))}
          />
        </View>
      )}

      <View style={[styles.line, styles.heading]}>
        <Txt kind="section" heading style={styles.grow}>
          Templates
        </Txt>
        {templates.length > 0 && (
          <Button
            look="plain"
            icon="add"
            label="New"
            accessibilityLabel="New template or folder"
            onPress={() => setAdding(true)}
          />
        )}
      </View>
      {templates.length === 0 && (
        <View style={styles.top}>
          <Txt quiet>
            A template holds the exercises, weights and reps of a workout you repeat, such as Push or Pull. Then one tap
            starts it.
          </Txt>
          <Button
            look="outlined"
            icon="add"
            label="New template"
            onPress={() => openPage({ pathname: '/name', params: { of: 'new-template' } })}
          />
          {isNew && (
            <Button look="outlined" label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
          )}
        </View>
      )}
      {templates.length > many && <SearchBox label="Search by name or exercise" value={text} onChange={setText} />}
      {words.length > 0 ? (
        <View>
          {found.map(row)}
          {found.length === 0 && <Txt quiet>No template has “{text.trim()}” in its name or exercises.</Txt>}
        </View>
      ) : (
        <View>
          {templates.filter(({ folderId }) => folderId === null).map(row)}
          {folders.map((folder) => {
            const inside = templates.filter((template) => template.folderId === folder.id);
            return (
              <View key={folder.id}>
                <View style={styles.line}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: folder.isOpen }}
                    accessibilityLabel={`${folder.name}, ${count(inside.length)}`}
                    onPress={() => save(({ db }) => openFolder(db, folder.id, !folder.isOpen))}
                    style={({ pressed }) => [styles.folder, pressed && styles.pressed]}>
                    <Icon name={folder.isOpen ? 'chevron-down' : 'chevron-forward'} size={20} color={theme.quiet} />
                    <Txt kind="section" style={styles.shrink}>
                      {folder.name}
                    </Txt>
                    {!folder.isOpen && <Txt quiet>{count(inside.length)}</Txt>}
                  </Pressable>
                  <IconButton
                    label={`${folder.name} options`}
                    icon="ellipsis-horizontal"
                    onPress={() => setFolderId(folder.id)}
                  />
                </View>
                <Rule />
                {folder.isOpen && inside.map(row)}
                {folder.isOpen && inside.length === 0 && (
                  <>
                    <Button
                      look="plain"
                      icon="add"
                      label="Add its first template"
                      onPress={() => openPage({ pathname: '/name', params: { of: 'new-template', id: folder.id } })}
                    />
                    <Rule />
                  </>
                )}
              </View>
            );
          })}
          <LinkRow
            label="Programs"
            detail="Whole plans for a week, ready to use"
            onPress={() => openPage('/programs')}
          />
        </View>
      )}

      <TemplateSheet
        plan={chosen}
        units={units}
        running={running?.name ?? null}
        onClose={() => setChosen(null)}
        onStart={startFrom}
        onEdit={({ id }) => {
          setChosen(null);
          openPage({ pathname: '/template/[id]', params: { id } });
        }}
      />
      <FolderMenu
        folder={folders[place] ?? null}
        count={templates.filter((template) => template.folderId === folderId).length}
        place={place + 1}
        places={folders.length}
        onClose={() => setFolderId(null)}
      />
      <Sheet open={isAdding} onClose={() => setAdding(false)} title="New">
        <MenuRow
          icon="add"
          label="Template"
          note="You pick the exercises"
          onPress={() => {
            setAdding(false);
            openPage({ pathname: '/name', params: { of: 'new-template' } });
          }}
        />
        <MenuRow
          icon="calendar-outline"
          label="Templates from a program"
          note="A whole plan for a week"
          onPress={() => {
            setAdding(false);
            openPage('/programs');
          }}
        />
        <MenuRow
          icon="folder-outline"
          label="Folder"
          note="Keeps templates together"
          onPress={() => {
            setAdding(false);
            openPage({ pathname: '/name', params: { of: 'new-folder' } });
          }}
        />
      </Sheet>
    </ScrollView>
  );
}

const count = (templates: number) => (templates === 1 ? '1 template' : `${templates} templates`);

function TemplateRow({ plan, onPress }: { plan: Plan; onPress: () => void }) {
  const names = plan.exercises.map(({ name }) => shortName(name));
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.template, pressed && styles.pressed]}>
        <View style={styles.line}>
          <Txt style={[styles.grow, styles.name]}>{plan.name}</Txt>
          <Txt kind="small" quiet>
            {plan.lastDay ? dayLabel(plan.lastDay) : 'Not done yet'}
          </Txt>
        </View>
        <Txt kind="small" quiet>
          {firstFew(names) || 'No exercises yet'}
        </Txt>
      </Pressable>
      <Rule />
    </>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: gutter, paddingBottom: 48 },
  top: { gap: 12 },
  next: { gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  heading: { minHeight: 48, paddingTop: 8, marginBottom: -10 },
  folder: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  shrink: { flexShrink: 1 },
  template: { minHeight: 64, paddingVertical: 12, gap: 3 },
  name: { fontWeight: '700' },
  pressed: { opacity: 0.6 },
});

import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Empty } from '@/components/art';
import { Card, Rows } from '@/components/card';
import { Figure } from '@/components/drawing';
import { Tap, wide } from '@/components/tap';
import { Elapsed } from '@/components/elapsed';
import { FolderMenu } from '@/components/folder-menu';
import { MenuRow } from '@/components/menu-row';
import { SearchBox } from '@/components/search-box';
import { Sheet } from '@/components/sheet';
import { type Plan, TemplateSheet } from '@/components/template-sheet';
import { Big, big, Button, Heading, Icon, IconButton, LinkRow, Rule, Txt } from '@/components/ui';
import { WeekStrip } from '@/components/week-strip';
import { getFolders, openFolder } from '@/db/folders';
import { getUnits } from '@/db/profile';
import { getExercises } from '@/db/sets';
import { getTemplates } from '@/db/templates';
import { getWeeksInARow, upNext } from '@/db/training-week';
import { currentWorkout, hasWorkouts, lastOf, type StartFrom, startWorkout } from '@/db/workouts';
import { dayInText, dayLabel, duration, today, workoutName } from '@/lib/dates';
import { openPage } from '@/lib/open-page';
import { firstFew, plain, shortName, unbrokenDate } from '@/lib/text';
import { nextText } from '@/lib/training-week';
import { useListQuery, useSave } from '@/state/database';
import { useFirstWeekday } from '@/state/settings';
import { between, gutter, useTheme } from '@/theme';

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
  const weekStart = useFirstWeekday();
  const { running, templates, folders, next, plannedFor, last, week, streak, units, isNew } = useListQuery(
    ({ db }) => {
      const list: Plan[] = getTemplates(db).map((template) => ({
        ...template,
        exercises: getExercises(db, 'template', template.id),
      }));
      const running = currentWorkout(db);
      const { next: up, week } = upNext(db, today(), weekStart)(today());
      const next = (!running && list.find(({ id }) => id === up?.plan.id)) || null;
      return {
        running,
        templates: list,
        folders: getFolders(db),
        next,
        plannedFor: up?.plannedFor ?? null,
        last: next && lastOf(db, next.id, next.name),
        week,
        streak: week ? getWeeksInARow(db, today(), weekStart) : 0,
        units: getUnits(db),
        isNew: list.length === 0 && !hasWorkouts(db),
      };
    },
    [weekStart],
  );

  const start = (name: string, from?: StartFrom) => open(save(({ db }) => startWorkout(db, today(), name, from)));
  const startFrom = ({ id, name }: Plan) => {
    setChosen(null);
    start(name, { holder: 'template', id });
  };
  const took = last && duration(last.startedAt, last.finishedAt ?? last.startedAt);
  const strip = week && (
    <View>
      <Rule />
      <WeekStrip days={week} streak={streak} onPress={() => openPage('/training-week')} />
    </View>
  );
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
        <Card style={!week && styles.top}>
          <View style={styles.line}>
            <Txt kind="small" quiet style={styles.grow}>
              Going on now
            </Txt>
            <Elapsed since={running.startedAt} />
          </View>
          <Big size={big.title} accessibilityRole="header" style={styles.running}>
            {running.name}
          </Big>
          <Button label="Continue workout" onPress={() => open(running.id)} />
          {strip}
        </Card>
      ) : next ? (
        <Card style={!week && styles.top}>
          <Tap
            accessibilityRole="button"
            accessibilityHint="Shows what’s in it"
            onPress={() => setChosen(next)}
            style={[wide, styles.next]}>
            <View style={styles.words}>
              <Txt kind="small" quiet>
                {nextText(plannedFor, today())}
              </Txt>
              <Big size={big.title}>{next.name}</Big>
              <Txt kind="small" quiet>
                {last
                  ? `Last time ${[unbrokenDate(dayInText(last.day)), took].filter(Boolean).join(', ')}`
                  : 'You haven’t done this one yet'}
              </Txt>
            </View>
            {/* It stands on the button. */}
            <Figure exerciseId={next.exercises[0]!.exerciseId} room={116} />
          </Tap>
          {/* With a plan, it only stands out on its own day. */}
          <Button
            look={plannedFor === null || plannedFor === today() ? 'filled' : 'tonal'}
            label={`Start ${next.name}`}
            onPress={() => startFrom(next)}
          />
          <Button look="tonal" label="Empty workout" onPress={() => start(workoutName(new Date()))} />
          {strip}
        </Card>
      ) : (
        <Button
          look={templates.length === 0 ? 'filled' : 'tonal'}
          label="Start an empty workout"
          onPress={() => start(workoutName(new Date()))}
        />
      )}

      <Heading
        action={
          templates.length > 0 && (
            <Button
              look="plain"
              icon="add"
              label="New"
              accessibilityLabel="New template or folder"
              onPress={() => setAdding(true)}
            />
          )
        }>
        Templates
      </Heading>
      {templates.length === 0 && (
        <Card>
          <Empty
            inside
            art="clipboard"
            title="Do a workout more than once?"
            text="A template holds its exercises, weights and reps, such as Push or Pull. Then one tap starts it.">
            <Button
              look="tonal"
              icon="add"
              label="New template"
              onPress={() => openPage({ pathname: '/name', params: { of: 'new-template' } })}
            />
            {isNew && (
              <Button look="tonal" label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
            )}
          </Empty>
        </Card>
      )}
      {templates.length > many && <SearchBox label="Search by name or exercise" value={text} onChange={setText} />}
      {words.length > 0 ? (
        <>
          <Rows>{found.map(row)}</Rows>
          {found.length === 0 && <Txt quiet>No template has “{text.trim()}” in its name or exercises.</Txt>}
        </>
      ) : (
        <>
          <Rows>{templates.filter(({ folderId }) => folderId === null).map(row)}</Rows>
          {folders.map((folder) => {
            const inside = templates.filter((template) => template.folderId === folder.id);
            return (
              <Rows key={folder.id}>
                <View style={styles.folderLine}>
                  <Tap
                    accessibilityRole="button"
                    accessibilityState={{ expanded: folder.isOpen }}
                    accessibilityLabel={`${folder.name}, ${count(inside.length)}`}
                    onPress={() => save(({ db }) => openFolder(db, folder.id, !folder.isOpen))}
                    style={styles.folder}>
                    <Icon name={folder.isOpen ? 'chevron-down' : 'chevron-forward'} size={20} color={theme.quiet} />
                    <Txt kind="strong" style={styles.grow}>
                      {folder.name}
                    </Txt>
                    {!folder.isOpen && (
                      <Txt kind="small" quiet>
                        {count(inside.length)}
                      </Txt>
                    )}
                  </Tap>
                  <IconButton
                    label={`${folder.name} options`}
                    icon="ellipsis-horizontal"
                    onPress={() => setFolderId(folder.id)}
                  />
                </View>
                {folder.isOpen && inside.map(row)}
                {folder.isOpen && inside.length === 0 && (
                  <Button
                    look="plain"
                    icon="add"
                    label="Add its first template"
                    onPress={() => openPage({ pathname: '/name', params: { of: 'new-template', id: folder.id } })}
                  />
                )}
              </Rows>
            );
          })}
          <Rows>
            <LinkRow
              label="Programs"
              detail="Whole plans for a week, ready to use"
              onPress={() => openPage('/programs')}
            />
            {templates.length > 0 && !week && (
              <LinkRow
                label="Training week"
                detail="If you train on fixed days"
                onPress={() => openPage('/training-week')}
              />
            )}
          </Rows>
        </>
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
        <View>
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
        </View>
      </Sheet>
    </ScrollView>
  );
}

const count = (templates: number) => (templates === 1 ? '1 template' : `${templates} templates`);

function TemplateRow({ plan, onPress }: { plan: Plan; onPress: () => void }) {
  const names = plan.exercises.map(({ name }) => shortName(name));
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={[wide, styles.template]}>
      <View style={styles.line}>
        <Txt kind="strong" style={styles.grow}>
          {plan.name}
        </Txt>
        <Txt kind="small" quiet>
          {plan.lastDay ? dayLabel(plan.lastDay) : 'Not done yet'}
        </Txt>
      </View>
      <Txt kind="small" quiet>
        {firstFew(names) || 'No exercises yet'}
      </Txt>
    </Tap>
  );
}

const styles = StyleSheet.create({
  page: { gap: between, padding: gutter, paddingBottom: 48 },
  top: { paddingBottom: gutter },
  running: { paddingBottom: 8 },
  next: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: -12,
    marginBottom: -between,
    paddingTop: 12,
  },
  words: { flex: 1, gap: 4, alignSelf: 'flex-start', paddingTop: 4, paddingBottom: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1 },
  folderLine: { flexDirection: 'row', alignItems: 'center', marginLeft: -gutter, marginRight: -12 },
  folder: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingHorizontal: gutter },
  template: { minHeight: 64, justifyContent: 'center', paddingVertical: 8 },
});

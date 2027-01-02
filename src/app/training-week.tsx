import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Empty } from '@/components/art';
import { Rows } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { Tap, wide } from '@/components/tap';
import { Button, CheckRow, Header, Heading, Icon, LinkRow, Page, SmallHeading, Txt } from '@/components/ui';
import { type Folder, getFolders } from '@/db/folders';
import { getPlannedDays } from '@/db/planned-days';
import { getTargets } from '@/db/targets';
import { getTemplates, type Template } from '@/db/templates';
import { getTrainingPlan } from '@/db/training-plan';
import { clearWeek, fullTemplates, planDay, planWeek } from '@/db/training-week';
import { clockTime, today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { readReminders } from '@/lib/reminders';
import { firstFew } from '@/lib/text';
import type { Planned, PlannedDay } from '@/lib/training-week';
import { weekdayName, weekdaysText, weekFrom } from '@/lib/weekdays';
import { useQuery, useSave } from '@/state/database';
import { useFirstWeekday, useSettings } from '@/state/settings';
import { say } from '@/state/toast';
import { useTheme, useZoom } from '@/theme';

/** What's on a day of the week, in words. */
function planText(one: PlannedDay, templates: Template[], folders: Folder[]): string {
  if (one.templateId !== null) return templates.find(({ id }) => id === one.templateId)?.name ?? '';
  return `${folders.find(({ id }) => id === one.folderId)?.name ?? ''}, in turn`;
}

/** Which workout goes on which day of the week. Nobody has to: without it, the app picks what you did longest ago. */
export default function TrainingWeek() {
  const save = useSave();
  const theme = useTheme();
  const zoom = Math.min(useZoom(), 1.6);
  const weekStart = useFirstWeekday();
  const week = weekFrom(weekStart);
  const reminder = readReminders(useSettings().reminders).find(({ about }) => about === 'workout');
  const { planned, templates, full, folders, hasTargets, more } = useQuery(
    ({ db }) => ({
      planned: getPlannedDays(db),
      templates: getTemplates(db),
      full: fullTemplates(db).map(({ id }) => id),
      folders: getFolders(db),
      hasTargets: getTargets(db, today()) !== null,
      more: getTrainingPlan(db, today()),
    }),
    [],
  );
  /** Only when they're other days than the ones of this week. */
  const ownDays = (weekdays: number[]) =>
    weekdays.join() === planned.map(({ weekday }) => weekday).join() ? undefined : weekdaysText(weekdays, weekStart);
  const [open, setOpen] = useState<number | null>(null);
  const on = (weekday: number | null) => planned.find((one) => one.weekday === weekday);
  const chosen = on(open);

  function put(what: Planned | null) {
    if (open !== null) save(({ db }) => planDay(db, today(), open, what));
    setOpen(null);
  }
  function clear() {
    save(({ db }) => clearWeek(db));
    say('Your week is clear', () => save(({ db }) => planWeek(db, planned)));
  }
  function makeTemplate() {
    setOpen(null);
    openPage({ pathname: '/name', params: { of: 'new-template' } });
  }

  const groups = [{ id: null, name: 'Your templates' }, ...folders].map(({ id, name }) => {
    const plans = templates.filter(({ folderId }) => folderId === id);
    return { id, name, plans, turns: plans.filter((plan) => full.includes(plan.id)).map((plan) => plan.name) };
  });

  if (templates.length === 0) {
    return (
      <Page header={<Header back title="Training week" />}>
        <Empty
          art="clipboard"
          title="Nothing to put on a day yet"
          text="A training week is made of your templates. Make one first, or pick a program.">
          <Button look="tonal" icon="add" label="New template" onPress={makeTemplate} />
          <Button look="tonal" label="See the programs" onPress={() => openPage('/programs')} />
        </Empty>
      </Page>
    );
  }
  return (
    <Page header={<Header back title="Training week" />}>
      <Txt quiet>Pick one of your templates for each day you train. You can always do another workout.</Txt>
      <Rows>
        {week.map((weekday) => {
          const one = on(weekday);
          const text = one && planText(one, templates, folders);
          return (
            <Tap
              key={weekday}
              accessibilityRole="button"
              accessibilityLabel={`${weekdayName(weekday, 'long')}, ${text ?? 'nothing planned'}`}
              onPress={() => setOpen(weekday)}
              style={[wide, styles.line]}>
              <Txt quiet style={{ width: 48 * zoom }}>
                {weekdayName(weekday, 'short')}
              </Txt>
              <Txt kind="strong" style={styles.grow}>
                {text}
              </Txt>
              <Icon name={one ? 'chevron-forward' : 'add'} size={20} color={theme.quiet} />
            </Tap>
          );
        })}
      </Rows>
      {planned.length > 0 && (
        <>
          <Heading>On these days</Heading>
          <Rows>
            <LinkRow
              label="Remind me"
              value={reminder ? clockTime(new Date(2026, 0, 1, 0, reminder.at).toISOString()) : 'Off'}
              detail={reminder && ownDays(reminder.weekdays)}
              onPress={() => openPage('/settings/reminders')}
            />
            {hasTargets && (
              <LinkRow
                label="Eat more"
                value={more ? `${showNumber(more.extra)} kcal` : 'Off'}
                detail={more ? ownDays(more.weekdays) : undefined}
                onPress={() => openPage('/targets')}
              />
            )}
          </Rows>
          <Button look="tonal" label="Clear the week" onPress={clear} />
        </>
      )}

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open === null ? '' : weekdayName(open, 'long')}>
        <View>
          <CheckRow oneOf label="Nothing" checked={chosen === undefined} onChange={() => put(null)} />
          {groups.map(({ id, name, plans, turns }) => (
            <View key={id}>
              {plans.length > 0 && <SmallHeading>{name}</SmallHeading>}
              {plans.map((plan) => (
                <CheckRow
                  key={plan.id}
                  oneOf
                  label={plan.name}
                  detail={full.includes(plan.id) ? undefined : 'No exercises yet'}
                  checked={chosen?.templateId === plan.id}
                  onChange={() => put({ templateId: plan.id, folderId: null })}
                />
              ))}
              {id !== null && turns.length > 1 && (
                <CheckRow
                  oneOf
                  label="All of these in turn"
                  detail={turns.length > 3 ? firstFew(turns, 3) : turns.join(', then ')}
                  checked={chosen?.folderId === id}
                  onChange={() => put({ templateId: null, folderId: id })}
                />
              )}
            </View>
          ))}
          <Button look="plain" icon="add" label="New template" onPress={makeTemplate} />
        </View>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingVertical: 8 },
  grow: { flex: 1 },
});

import { useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { Rows } from '@/components/card';
import { ClockField } from '@/components/clock-field';
import { Button, Header, Page, SwitchRow, Txt } from '@/components/ui';
import { Weekdays } from '@/components/weekdays';
import { SameAsWeek } from '@/components/same-as-week';
import { getMeals } from '@/db/meals';
import { plannedWeekdays } from '@/db/planned-days';
import { changeSettings } from '@/db/settings';
import { getTrainingPlan } from '@/db/training-plan';
import { fromClock, toClock } from '@/lib/clock';
import { today } from '@/lib/dates';
import { askToNotify, mayNotify } from '@/lib/notify';
import { newReminder, readReminders, type Reminder, withReminder } from '@/lib/reminders';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

/** Notifications for what isn't logged yet, at a time of your own. */
export default function Reminders() {
  const theme = useTheme();
  const save = useSave();
  const { reminders } = useSettings();
  const { meals, trainingDays } = useQuery(({ db }) => {
    const planned = plannedWeekdays(db);
    return {
      meals: getMeals(db),
      trainingDays: planned.length > 0 ? planned : (getTrainingPlan(db, today())?.weekdays ?? [1, 3, 5]),
    };
  }, []);
  const [allowed, setAllowed] = useState(true);
  const list = readReminders(reminders);

  // Looks again when you come back from the phone's settings.
  useEffect(() => {
    const look = () => mayNotify().then(setAllowed, () => {});
    look();
    const listener = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => listener.remove();
  }, []);

  const change = (about: Reminder['about'], next: Reminder | null) =>
    save(({ db }) => changeSettings(db, { reminders: withReminder(reminders, about, next) }));

  async function start(about: Reminder['about']) {
    change(about, newReminder(about, about === 'workout' ? trainingDays : undefined));
    setAllowed((await mayNotify()) || (await askToNotify()));
  }

  const row = (about: Reminder['about'], label: string) => {
    const one = list.find((other) => other.about === about);
    return (
      <View key={about}>
        <SwitchRow
          label={label}
          checked={one !== undefined}
          onChange={(on) => (on ? start(about) : change(about, null))}
        />
        {one && <When reminder={one} label={label} onChange={(next) => change(about, next)} />}
      </View>
    );
  };

  return (
    <Page header={<Header back title="Reminders" />}>
      <Txt quiet>A notification at the time you pick, and only when nothing is logged yet.</Txt>
      {!allowed && list.length > 0 && (
        <>
          <Txt style={{ color: theme.problem }}>Your phone doesn’t let the app show notifications.</Txt>
          <Button look="tonal" label="Allow it in the phone’s settings" onPress={() => Linking.openSettings()} />
        </>
      )}
      <Rows>
        {row('weight', 'Weigh-in')}
        {row('workout', 'Workout')}
      </Rows>
      <Rows>{meals.map(({ id, name }) => row(`meal:${id}`, name))}</Rows>
    </Page>
  );
}

/** The time, and for a weigh-in or a workout also the days. */
function When({
  reminder,
  label,
  onChange,
}: {
  reminder: Reminder;
  label: string;
  onChange: (next: Reminder) => void;
}) {
  const [clock, setClock] = useState(() => toClock(reminder.at));
  return (
    <View style={{ paddingBottom: 8 }}>
      <ClockField
        label="Time"
        spoken={`${label}, time`}
        value={clock}
        onChange={(next) => {
          setClock(next);
          const at = fromClock(next);
          if (at !== null) onChange({ ...reminder, at });
        }}
      />
      {!reminder.about.startsWith('meal:') && (
        <Weekdays chosen={reminder.weekdays} onChange={(weekdays) => onChange({ ...reminder, weekdays })} />
      )}
      {reminder.about === 'workout' && (
        <SameAsWeek chosen={reminder.weekdays} onUse={(weekdays) => onChange({ ...reminder, weekdays })} />
      )}
    </View>
  );
}

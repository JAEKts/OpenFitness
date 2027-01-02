import { homeWidget } from '../../../modules/home-widget';
import { Card, Rows } from '@/components/card';
import { RestTime } from '@/components/rest-time';
import { Section } from '@/components/section';
import { Choice, Header, LinkRow, Page, SwitchRow, Txt } from '@/components/ui';
import { plannedWeekdays } from '@/db/planned-days';
import { getUnits, getUsualRest, setUsualRest } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { openPage } from '@/lib/open-page';
import { platesOf } from '@/lib/settings';
import { weekdaysText } from '@/lib/weekdays';
import { useQuery, useSave } from '@/state/database';
import { useFirstWeekday, useSettings } from '@/state/settings';

export default function WorkoutSettings() {
  const save = useSave();
  const weekStart = useFirstWeekday();
  const { rest, unit, planned } = useQuery(
    ({ db }) => ({ rest: getUsualRest(db), unit: getUnits(db).weight, planned: plannedWeekdays(db) }),
    [],
  );
  const settings = useSettings();
  const { restBuzz, restSound, screenOn, lastTime, effort, platesShown, recordNotice } = settings;

  return (
    <Page header={<Header back title="Workouts" />}>
      <Section title="Rest between sets">
        <Rows>
          <RestTime
            label="Usual rest"
            seconds={rest}
            onChange={(seconds) => save(({ db }) => setUsualRest(db, seconds))}
          />
        </Rows>
        <Txt kind="small" quiet>
          It starts when you tick a set. Any exercise can have its own.
        </Txt>
      </Section>
      <Section title="When a rest is over">
        <Rows>
          <SwitchRow
            label="Vibrate"
            detail="Also when the phone is silent"
            checked={restBuzz}
            onChange={(on) => save(({ db }) => changeSettings(db, { restBuzz: on }))}
          />
          <SwitchRow
            label="Play a sound"
            detail="The one for notifications, unless the phone is silent"
            checked={restSound}
            onChange={(on) => save(({ db }) => changeSettings(db, { restSound: on }))}
          />
        </Rows>
      </Section>
      <Section title="Last time’s numbers">
        <Card>
          <Txt quiet>What’s next to each set is from the latest:</Txt>
          <Choice
            options={[
              { value: 'any', label: 'Any workout' },
              { value: 'template', label: 'Same template' },
            ]}
            value={lastTime}
            onChange={(next) => save(({ db }) => changeSettings(db, { lastTime: next }))}
          />
        </Card>
      </Section>
      <Section title="How hard a set was">
        <Card>
          <Txt quiet>Asks after each set how many more reps you had in you. An RPE of 8 is two left.</Txt>
          <Choice
            options={[
              { value: 'off', label: 'Don’t ask' },
              { value: 'left', label: 'Reps left' },
              { value: 'rpe', label: 'RPE' },
            ]}
            value={effort}
            onChange={(next) => save(({ db }) => changeSettings(db, { effort: next }))}
          />
        </Card>
      </Section>
      <Section title="With a barbell">
        <Rows>
          <SwitchRow
            label="Plates for each side"
            detail="Under the next set"
            checked={platesShown}
            onChange={(on) => save(({ db }) => changeSettings(db, { platesShown: on }))}
          />
          <LinkRow
            label="Your plates"
            detail={`${platesOf(settings, unit).join(', ') || 'None'} ${unit}`}
            onPress={() => openPage('/settings/plates')}
          />
        </Rows>
      </Section>
      <Section title="More">
        <Rows>
          <SwitchRow
            label="Say it when you beat a record"
            detail="Your heaviest weight, best one-rep max or most reps"
            checked={recordNotice}
            onChange={(on) => save(({ db }) => changeSettings(db, { recordNotice: on }))}
          />
          <SwitchRow
            label="Keep the screen on"
            detail="During a workout. It uses more battery."
            checked={screenOn}
            onChange={(on) => save(({ db }) => changeSettings(db, { screenOn: on }))}
          />
          <LinkRow
            label="Training week"
            detail={
              planned.length === 0 ? 'Off. Puts your templates on days of the week' : weekdaysText(planned, weekStart)
            }
            onPress={() => openPage('/training-week')}
          />
          {homeWidget?.canPin() && (
            <LinkRow
              label="Put it on your home screen"
              detail="A widget with your next workout"
              onPress={() => homeWidget?.pin('workout')}
            />
          )}
        </Rows>
      </Section>
    </Page>
  );
}

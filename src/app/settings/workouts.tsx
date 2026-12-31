import { RestTime } from '@/components/rest-time';
import { Section } from '@/components/section';
import { CheckRow, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getUnits, getUsualRest, setUsualRest } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { openPage } from '@/lib/open-page';
import { platesOf } from '@/lib/settings';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

export default function WorkoutSettings() {
  const save = useSave();
  const { rest, unit } = useQuery(({ db }) => ({ rest: getUsualRest(db), unit: getUnits(db).weight }), []);
  const settings = useSettings();
  const { restBuzz, restSound, screenOn, lastTime, effort, platesShown, recordNotice } = settings;

  return (
    <Page header={<Header back title="Workouts" />}>
      <Section title="Rest between sets">
        <RestTime
          label="Usual rest"
          seconds={rest}
          onChange={(seconds) => save(({ db }) => setUsualRest(db, seconds))}
        />
        <Txt quiet>It starts when you tick a set. Any exercise can have a rest of its own.</Txt>
      </Section>
      <Rule />
      <Section title="When a rest is over">
        <CheckRow
          label="Vibrate"
          detail="Also when the phone is silent"
          checked={restBuzz}
          onChange={(on) => save(({ db }) => changeSettings(db, { restBuzz: on }))}
        />
        <CheckRow
          label="Play a sound"
          detail="The one your phone uses for notifications. Not when the phone is silent."
          checked={restSound}
          onChange={(on) => save(({ db }) => changeSettings(db, { restSound: on }))}
        />
      </Section>
      <Rule />
      <Section title="Last time’s numbers">
        <Txt quiet>
          What’s beside each set, and faint in its empty boxes, is from the latest workout with that exercise. Or from
          the latest one that started from the same template, if there is one.
        </Txt>
        <Choice
          options={[
            { value: 'any', label: 'Any workout' },
            { value: 'template', label: 'Same template' },
          ]}
          value={lastTime}
          onChange={(next) => save(({ db }) => changeSettings(db, { lastTime: next }))}
        />
      </Section>
      <Rule />
      <Section title="How hard a set was">
        <Txt quiet>
          After you tick a set, the app can ask how many more reps you could have done. RPE is the same on a scale: 10
          is all you had, and 8 is two reps left.
        </Txt>
        <Choice
          options={[
            { value: 'off', label: 'Don’t ask' },
            { value: 'left', label: 'Reps left' },
            { value: 'rpe', label: 'RPE' },
          ]}
          value={effort}
          onChange={(next) => save(({ db }) => changeSettings(db, { effort: next }))}
        />
      </Section>
      <Rule />
      <Section title="With a barbell">
        <CheckRow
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
      </Section>
      <Rule />
      <Section title="Records">
        <CheckRow
          label="Say so right away"
          detail="When a set beats your heaviest weight, your best one-rep max, or your most reps"
          checked={recordNotice}
          onChange={(on) => save(({ db }) => changeSettings(db, { recordNotice: on }))}
        />
      </Section>
      <Rule />
      <Section title="The screen">
        <CheckRow
          label="Keep it on"
          detail="As long as a workout is open. It uses more battery."
          checked={screenOn}
          onChange={(on) => save(({ db }) => changeSettings(db, { screenOn: on }))}
        />
      </Section>
    </Page>
  );
}

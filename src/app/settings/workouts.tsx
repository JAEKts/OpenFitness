import { RestTime } from '@/components/rest-time';
import { Section } from '@/components/section';
import { CheckRow, Choice, Header, Page, Rule, Txt } from '@/components/ui';
import { getUsualRest, setUsualRest } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

export default function WorkoutSettings() {
  const save = useSave();
  const rest = useQuery(({ db }) => getUsualRest(db), []);
  const { restBuzz, restSound, screenOn, lastTime } = useSettings();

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

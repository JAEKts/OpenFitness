import { router } from 'expo-router';

import { Rows } from '@/components/card';
import { Header, LinkRow, Page, SwitchRow, Txt } from '@/components/ui';
import { keepDay, type LoggedDay, loggedDays } from '@/db/logged-days';
import { dayInText, dayLabel } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { useListQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';

/** The days that don't count towards your burn, because something is probably missing or mistyped. */
export default function LeftOut() {
  const { openDay } = useLogTarget();
  const save = useSave();
  const odd = useListQuery(({ db }) => loggedDays(db).filter(({ isOdd }) => isOdd), []);
  const latest = [...odd].reverse();
  const open = ({ day }: LoggedDay) => {
    openDay(day);
    router.dismissTo('/');
  };

  return (
    <Page header={<Header back title="Days left out" />}>
      <Txt>
        Every day you log counts towards your burn, except days that are more than 30% above or below what you usually
        eat. Most likely a meal is missing there, or an amount is off.
      </Txt>
      {latest.length === 0 ? (
        <Txt quiet>Right now that’s none of your days.</Txt>
      ) : (
        <Txt quiet>Open a day to fix it. If it’s right the way it is, let it count.</Txt>
      )}
      {latest.map((day) => (
        <Rows key={day.day}>
          <LinkRow label={dayLabel(day.day)} detail={describe(day)} onPress={() => open(day)} />
          <SwitchRow
            label="Let it count"
            spoken={`Let it count, ${dayInText(day.day)}`}
            checked={day.isKept}
            onChange={(keep) => save(({ db }) => keepDay(db, day.day, keep))}
          />
        </Rows>
      ))}
    </Page>
  );
}

const describe = ({ kcal, usual }: LoggedDay) =>
  `${showNumber(kcal)} kcal. Around then you usually had ${showNumber(usual!)}.`;

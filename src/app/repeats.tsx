import { useState } from 'react';

import { Empty } from '@/components/art';
import { Rows } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { Button, Header, LinkRow, Page } from '@/components/ui';
import { Weekdays } from '@/components/weekdays';
import { getRepeats, goOnRepeating, setWeekdays, stopRepeat } from '@/db/repeats';
import { amountText } from '@/lib/portions';
import { weekdaysText } from '@/lib/weekdays';
import { useQuery, useSave } from '@/state/database';
import { useFirstWeekday } from '@/state/settings';
import { say } from '@/state/toast';

/** The foods that log themselves, and on which days. */
export default function Repeats() {
  const save = useSave();
  const weekStart = useFirstWeekday();
  const repeats = useQuery(({ db }) => getRepeats(db), []);
  const [open, setOpen] = useState<string | null>(null);
  // It stays on the sheet while that slides away.
  const [last, setLast] = useState(repeats[0]);
  const chosen = repeats.find(({ id }) => id === open);
  if (chosen && chosen !== last) setLast(chosen);
  const close = () => setOpen(null);

  function stop(id: string, name: string) {
    save(({ db }) => stopRepeat(db, id));
    say(`${name} doesn’t repeat anymore`, () => save(({ db }) => goOnRepeating(db, id)));
    close();
  }

  return (
    <Page header={<Header back title="Foods that repeat" />}>
      {repeats.length === 0 && (
        <Empty
          art="mug"
          title="Nothing repeats yet"
          text="Open a food you log and pick the days under Repeat, such as every day for your coffee. It’s in your diary by itself from then on."
        />
      )}
      <Rows>
        {repeats.map(({ id, name, portion, quantity, amount, unit, meal, weekdays }) => (
          <LinkRow
            key={id}
            label={name}
            detail={`${amountText(portion, quantity, amount, unit)}, ${meal}\n${weekdaysText(weekdays, weekStart)}`}
            onPress={() => setOpen(id)}
          />
        ))}
      </Rows>
      <Sheet
        open={chosen !== undefined}
        onClose={close}
        title={last?.name ?? ''}
        text="On these days, from tomorrow on. To change how much, open it in your diary.">
        <Weekdays
          chosen={last?.weekdays ?? []}
          onChange={(weekdays) => last && weekdays.length > 0 && save(({ db }) => setWeekdays(db, last.id, weekdays))}
        />
        <Button
          look="tonal"
          icon="trash-outline"
          label="Stop repeating it"
          onPress={() => last && stop(last.id, last.name)}
        />
        <Button label="Done" onPress={close} />
      </Sheet>
    </Page>
  );
}

import { useState } from 'react';

import { Month } from '@/components/month';
import { Sheet } from '@/components/sheet';
import { Button, Txt } from '@/components/ui';
import { daysWithFood } from '@/db/diary';
import { type Day, today, toMonth } from '@/lib/dates';
import { useQuery } from '@/state/database';

type Props = {
  open: boolean;
  onClose: () => void;
  day: Day;
  onChoose: (day: Day) => void;
  /** Without one, it's for going to a day. */
  title?: string;
  /** Leaves out days, next to those that are still to come. */
  canChoose?: (day: Day) => boolean;
};

/** A calendar, for getting to a day without going past all the ones in between. */
export function PickDay(props: Props) {
  // The calendar starts over each time it opens, at the month of the day that's shown.
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title ?? 'Which day?'}>
      {props.open && <Calendar {...props} />}
    </Sheet>
  );
}

function Calendar({ day, onChoose, title, canChoose = () => true }: Props) {
  const [month, setMonth] = useState(() => toMonth(day));
  const logged = useQuery(({ db }) => new Set(daysWithFood(db, month)), [month]);
  return (
    <>
      <Month
        month={month}
        onChangeMonth={setMonth}
        done={logged}
        doneMeans="food logged"
        canChoose={(other) => other <= today() && canChoose(other)}
        chosen={day}
        onChoose={(next) => onChoose(next ?? day)}
      />
      <Txt quiet>Green days have food on them.</Txt>
      {title === undefined && day !== today() && (
        <Button look="outlined" label="Go to today" onPress={() => onChoose(today())} />
      )}
    </>
  );
}

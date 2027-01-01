import { Button, Txt } from '@/components/ui';
import { plannedWeekdays } from '@/db/planned-days';
import { useQuery } from '@/state/database';

type Props = { chosen: number[]; onUse: (weekdays: number[]) => void };

/** Says that these are the days of your training week, or offers them. There's nothing here without one. */
export function SameAsWeek({ chosen, onUse }: Props) {
  const week = useQuery(({ db }) => plannedWeekdays(db), []);
  if (week.length === 0) return null;
  return chosen.join() === week.join() ? (
    <Txt kind="small" quiet>
      The days of your training week. When you change it, these go along.
    </Txt>
  ) : (
    <Button look="plain" label="Use the days of my training week" onPress={() => onUse(week)} />
  );
}

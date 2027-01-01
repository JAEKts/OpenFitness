import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Rows } from '@/components/card';
import { ClockField } from '@/components/clock-field';
import { useLeaveGuard } from '@/components/leave-guard';
import { NumberBox } from '@/components/number-box';
import { PickDay } from '@/components/pick-day';
import { Button, FieldRow, Header, LinkRow, Notices, Page, Txt } from '@/components/ui';
import { getWorkout, moveWorkout } from '@/db/workouts';
import { fromClock, minutesOf, toClock } from '@/lib/clock';
import { dayLabel, isTwelveHour, today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';
import { useTheme } from '@/theme';

/** The day, the start and the length of a workout that's over. */
export default function WorkoutTime() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const save = useSave();
  const workout = useQuery(({ db }) => getWorkout(db, id), [id]);
  const began = new Date(workout?.startedAt ?? 0);
  const ended = new Date(workout?.finishedAt ?? workout?.startedAt ?? 0);

  const [day, setDay] = useState(workout?.day ?? today());
  const [clock, setClock] = useState(() => toClock(minutesOf(began)));
  const [minutes, setMinutes] = useState<number | null>(Math.round((ended.getTime() - began.getTime()) / 60_000));
  const [isPicking, setPicking] = useState(false);
  const [isAhead, setAhead] = useState(false);
  const { leave, question } = useLeaveGuard([day, clock.typed, clock.half, minutes]);

  const at = fromClock(clock);
  const isShort = minutes !== null && minutes <= 24 * 60;

  function confirm() {
    if (at === null || minutes === null || !isShort) return;
    const [year, month, date] = day.split('-').map(Number) as [number, number, number];
    const start = new Date(year, month - 1, date, Math.floor(at / 60), at % 60);
    setAhead(start > new Date());
    if (start > new Date()) return;
    save(({ db }) => moveWorkout(db, id, { day, start, minutes }));
    leave(goBack);
  }

  return (
    <Page header={<Header back title="Day and time" />}>
      <Rows>
        <LinkRow label="Day" value={dayLabel(day)} onPress={() => setPicking(true)} />
        <ClockField label="Start" spoken="Start in hours and minutes" value={clock} onChange={setClock} />
        <FieldRow label="Took" unit="min">
          <NumberBox kind="whole" label="Length in minutes" value={minutes} onChange={setMinutes} style={styles.box} />
        </FieldRow>
      </Rows>
      {(at === null || minutes === null) && (
        <Txt quiet>Fill in a time such as {isTwelveHour() ? '5:30' : '17:30'}, and how many minutes it took.</Txt>
      )}
      <Notices>{isAhead && <Txt style={{ color: theme.problem }}>That time is still to come.</Txt>}</Notices>
      <Button label="Save" disabled={at === null || !isShort} onPress={confirm} />
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        title="Which day was it?"
        green="workouts"
        day={day}
        onChoose={(next) => {
          setDay(next);
          setPicking(false);
        }}
      />
      {question}
    </Page>
  );
}

const styles = StyleSheet.create({
  box: { width: 96 },
});

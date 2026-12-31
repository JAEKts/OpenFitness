import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLeaveGuard } from '@/components/leave-guard';
import { NumberBox } from '@/components/number-box';
import { PickDay } from '@/components/pick-day';
import { Button, Choice, Header, LinkRow, Notices, Page, Rule, Txt } from '@/components/ui';
import { getWorkout, moveWorkout } from '@/db/workouts';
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
  const twelve = isTwelveHour();

  const [day, setDay] = useState(workout?.day ?? today());
  /** Hours and minutes, the way a box for minutes and seconds has them: 5:30 is 330. */
  const [clock, setClock] = useState<number | null>(
    (twelve ? began.getHours() % 12 || 12 : began.getHours()) * 60 + began.getMinutes(),
  );
  const [half, setHalf] = useState<'am' | 'pm'>(began.getHours() < 12 ? 'am' : 'pm');
  const [minutes, setMinutes] = useState<number | null>(Math.round((ended.getTime() - began.getTime()) / 60_000));
  const [isPicking, setPicking] = useState(false);
  const [isAhead, setAhead] = useState(false);
  const { leave, question } = useLeaveGuard([day, clock, half, minutes]);

  const hour = clock === null ? null : Math.floor(clock / 60);
  const isTime = hour !== null && (twelve ? hour >= 1 && hour <= 12 : hour < 24) && minutes !== null;
  const isShort = minutes !== null && minutes <= 24 * 60;

  function confirm() {
    if (!isTime || !isShort) return;
    const [year, month, date] = day.split('-').map(Number) as [number, number, number];
    const hours = twelve ? (hour % 12) + (half === 'pm' ? 12 : 0) : hour;
    const start = new Date(year, month - 1, date, hours, clock! % 60);
    setAhead(start > new Date());
    if (start > new Date()) return;
    save(({ db }) => moveWorkout(db, id, { day, start, minutes }));
    leave(goBack);
  }

  return (
    <Page header={<Header back title="Day and time" />}>
      <LinkRow label="Day" detail={dayLabel(day)} onPress={() => setPicking(true)} />
      <Rule />
      <View style={styles.content}>
        <View style={styles.line}>
          <Txt style={styles.grow}>Started at</Txt>
          <NumberBox
            kind="clock"
            label="Start in hours and minutes"
            value={clock}
            onChange={setClock}
            style={styles.box}
          />
        </View>
        {twelve && (
          <View style={styles.half}>
            <Choice
              options={[
                { value: 'am', label: 'AM' },
                { value: 'pm', label: 'PM' },
              ]}
              value={half}
              onChange={setHalf}
            />
          </View>
        )}
        <View style={styles.line}>
          <Txt style={styles.grow}>Took</Txt>
          <NumberBox kind="whole" label="Length in minutes" value={minutes} onChange={setMinutes} style={styles.box} />
          <Txt quiet>min</Txt>
        </View>
        {!isTime && <Txt quiet>Fill in a time such as {twelve ? '5:30' : '17:30'}, and how many minutes it took.</Txt>}
        <Notices>{isAhead && <Txt style={{ color: theme.problem }}>That time is still to come.</Txt>}</Notices>
        <Button label="Save" disabled={!isTime || !isShort} onPress={confirm} />
      </View>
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
  content: { gap: 14, paddingTop: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  grow: { flex: 1 },
  box: { width: 104 },
  half: { alignSelf: 'flex-end' },
});

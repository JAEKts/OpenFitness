import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ExerciseChart } from '@/components/charts';
import { Drawing } from '@/components/drawing';
import { Big, Button, CheckRow, Choice, Header, Icon, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { drawingsOf } from '@/db/drawings';
import { getExercise, pastSets, setKeyLift } from '@/db/exercises';
import { getUnits } from '@/db/profile';
import { type ExerciseDay, exerciseDays } from '@/db/progress';
import { dayLabel } from '@/lib/dates';
import { showClock, showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { repRecords } from '@/lib/rep-records';
import { bestSet, oneRepMax, showSet } from '@/lib/set-summary';
import { capital, withAnd } from '@/lib/text';
import type { Tracking } from '@/lib/tracking';
import { convertWeight, fromMetres, type Units } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { gutter, useTheme, useZoom } from '@/theme';

const firstShown = 10;

type Measure = Exclude<keyof ExerciseDay, 'day'>;
const names: Record<Measure, string> = {
  oneRepMax: 'One-rep max',
  heaviest: 'Heaviest',
  volume: 'Total weight',
  mostReps: 'Most reps',
  allReps: 'All reps',
  longest: 'Time',
  distance: 'Distance',
};
/** What there is to chart for each kind of exercise, the most telling one first. */
const measures: Record<Tracking, Measure[]> = {
  weight_reps: ['oneRepMax', 'heaviest', 'volume'],
  bodyweight_reps: ['mostReps', 'allReps', 'heaviest'],
  reps: ['mostReps', 'allReps'],
  duration: ['longest'],
  distance_duration: ['distance', 'longest'],
};

/** Turns what's stored into what's shown. */
function inWords(measure: Measure, units: Units) {
  if (measure === 'longest')
    return { change: (value: number) => value / 60, show: (value: number) => showClock(value * 60) };
  if (measure === 'distance') {
    return {
      change: (value: number) => fromMetres(value, units.distance),
      show: (value: number) => `${showNumber(value, 2)} ${units.distance}`,
    };
  }
  if (measure === 'mostReps' || measure === 'allReps') {
    return { change: (value: number) => value, show: (value: number) => `${showNumber(value)} reps` };
  }
  return {
    change: (value: number) => convertWeight(value, 'kg', units.weight),
    show: (value: number) => `${showNumber(value, measure === 'volume' ? 0 : 1)} ${units.weight}`,
  };
}

/** Videos of it, for what a drawing or a few lines can't show. */
function Videos({ name }: { name: string }) {
  const words = encodeURIComponent(`${name.replace(/[()]/g, '')} exercise form`);
  return (
    <LinkRow
      label="Look for a video"
      detail="Opens DuckDuckGo in your browser"
      leaves
      onPress={() => Linking.openURL(`https://duckduckgo.com/?q=${words}&iax=videos&ia=videos`)}
    />
  );
}

/** How to do it, one step at a time. Once you've done it, that's folded away until you ask for it. */
function Steps({ name, text, open }: { name: string; text: string; open: boolean }) {
  const theme = useTheme();
  const [isOpen, setOpen] = useState(open);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setOpen(!isOpen)}
        style={({ pressed }) => [styles.fold, pressed && styles.pressed]}>
        <Txt kind="section" style={styles.grow}>
          How to do it
        </Txt>
        <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={22} color={theme.quiet} />
      </Pressable>
      {isOpen && <Videos name={name} />}
      {isOpen &&
        text.split('\n').map((step, i) => (
          <View key={i} accessible style={styles.step}>
            <Txt quiet style={styles.number}>
              {i + 1}
            </Txt>
            <Txt style={styles.grow}>{step}</Txt>
          </View>
        ))}
      <Rule />
    </View>
  );
}

/** Everything about one exercise: how to do it, your best, and every time you did it. */
export default function ExercisePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState<Measure | null>(null);
  const zoom = useZoom();
  const save = useSave();
  const { width } = useWindowDimensions();
  const { exercise, drawings, past, units, days } = useQuery(
    ({ db, ref }) => ({
      exercise: getExercise(db, id),
      drawings: drawingsOf(ref, id),
      past: pastSets(db, id),
      units: getUnits(db),
      days: exerciseDays(db, id),
    }),
    [id],
  );
  if (!exercise) {
    return (
      <Page header={<Header back title="Exercise" />}>
        <Txt>This exercise is no longer in the list.</Txt>
      </Page>
    );
  }

  const { name, tracking, primary, secondary, instructions } = exercise;
  const working = past.flatMap(({ sets }) => sets).filter((set) => set.type !== 'warmup');
  const best = bestSet(tracking, working);
  const inUnit = (set: (typeof working)[number]) =>
    convertWeight(set.weight ?? 0, set.weightUnit ?? units.weight, units.weight);
  const strongest = Math.max(0, ...working.map((set) => oneRepMax(inUnit(set), set.reps ?? 0) ?? 0));
  const byReps = tracking === 'weight_reps' ? repRecords(past, units.weight) : [];
  // Only what there are at least two of: one dot isn't a chart.
  const pointsOf = (measure: Measure) =>
    days.flatMap(({ day, [measure]: value }) =>
      value !== null && value > 0 ? { day, value: inWords(measure, units).change(value) } : [],
    );
  const charts = measures[tracking].filter((measure) => pointsOf(measure).length > 1);
  const chart = picked !== null && charts.includes(picked) ? picked : charts[0];

  return (
    <Page header={<Header back title={name} />}>
      {drawings.length > 0 && <Drawing paths={drawings} size={Math.min(width - 2 * gutter, 260)} />}
      {primary && (
        <Txt quiet>
          {capital(withAnd(primary))}
          {secondary && `, helped by ${withAnd(secondary)}`}
        </Txt>
      )}
      {instructions ? (
        <Steps name={name} text={instructions} open={past.length === 0} />
      ) : (
        <>
          <Videos name={name} />
          <Rule />
        </>
      )}

      {best && (
        <View style={styles.section}>
          <View accessible style={styles.line}>
            <Txt style={styles.grow}>{tracking === 'duration' ? 'Longest' : 'Best set'}</Txt>
            <Big size={20}>{showSet(tracking, best, units)}</Big>
          </View>
          {/* The chart below says it too, once there is one. */}
          {strongest > 0 && !charts.includes('oneRepMax') && (
            <View accessible style={styles.line}>
              <Txt style={styles.grow}>Estimated one-rep max</Txt>
              <Big size={20}>
                {showNumber(strongest)} {units.weight}
              </Big>
            </View>
          )}
        </View>
      )}

      {chart && (
        <View style={styles.section}>
          {charts.length > 1 && (
            <Choice
              options={charts.map((measure) => ({ value: measure, label: names[measure] }))}
              value={chart}
              onChange={setPicked}
            />
          )}
          <ExerciseChart title={names[chart]} points={pointsOf(chart)} show={inWords(chart, units).show} />
        </View>
      )}
      {strongest > 0 && (
        <CheckRow
          label="Key lift"
          detail="Counts towards the strength line in Progress"
          checked={exercise.isKeyLift === 1}
          onChange={(on) => save(({ db }) => setKeyLift(db, id, on))}
        />
      )}

      {byReps.length > 1 && (
        <>
          <Txt kind="section" heading style={styles.heading}>
            Your best by reps
          </Txt>
          {byReps.map(({ from, reps, weight, day }) => (
            <View key={reps} accessible style={styles.record}>
              <Txt style={{ minWidth: 82 * zoom }}>
                {from === reps ? (reps === 1 ? '1 rep' : `${reps} reps`) : `${from}–${reps} reps`}
              </Txt>
              <Txt style={[styles.grow, styles.sets]}>
                {showNumber(weight, 1)} {units.weight}
              </Txt>
              <Txt quiet>{dayLabel(day)}</Txt>
            </View>
          ))}
        </>
      )}

      <Txt kind="section" heading style={styles.heading}>
        Your sets
      </Txt>
      {past.length === 0 && <Txt quiet>Nothing yet. Every time you do this exercise, its sets show up here.</Txt>}
      {past.slice(0, showAll ? undefined : firstShown).map((time) => (
        <View key={time.id}>
          <Pressable
            accessibilityRole="button"
            onPress={() => openPage({ pathname: '/workout/[id]', params: { id: time.workoutId } })}
            style={({ pressed }) => [styles.time, pressed && styles.pressed]}>
            <View style={styles.line}>
              <Txt style={[styles.grow, styles.day]}>{dayLabel(time.day)}</Txt>
              <Txt kind="small" quiet>
                {time.workoutName}
              </Txt>
            </View>
            <Txt style={styles.sets}>
              {time.sets
                .map((set) => showSet(tracking, set, units, true) + (set.type === 'warmup' ? ' warm-up' : ''))
                .join('   ')}
            </Txt>
          </Pressable>
          <Rule />
        </View>
      ))}
      {!showAll && past.length > firstShown && (
        <Button look="plain" label={`Show all ${past.length}`} onPress={() => setShowAll(true)} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8, paddingTop: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  heading: { paddingTop: 24, paddingBottom: 6 },
  record: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  time: { paddingVertical: 10, gap: 2 },
  day: { fontWeight: '600' },
  sets: { fontVariant: ['tabular-nums'] },
  fold: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  step: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  number: { width: 22, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Big, Button, Header, Page, Rule, Txt } from '@/components/ui';
import { getExercise, pastSets } from '@/db/exercises';
import { getWeightUnit } from '@/db/profile';
import { dayLabel } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { bestSet, oneRepMax, showSet } from '@/lib/set-summary';
import { capital, withAnd } from '@/lib/text';
import { convertWeight } from '@/lib/units';
import { useQuery } from '@/state/database';

const firstShown = 10;

/** Everything about one exercise: your best, every time you did it, and how to do it. */
export default function ExercisePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [showAll, setShowAll] = useState(false);
  const { exercise, past, unit } = useQuery(
    ({ db }) => ({ exercise: getExercise(db, id), past: pastSets(db, id), unit: getWeightUnit(db) }),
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
  const inUnit = (set: (typeof working)[number]) => convertWeight(set.weight ?? 0, set.weightUnit ?? unit, unit);
  const strongest = Math.max(0, ...working.map((set) => oneRepMax(inUnit(set), set.reps ?? 0) ?? 0));

  return (
    <Page header={<Header back title={name} />}>
      {primary && (
        <Txt quiet>
          {capital(withAnd(primary))}
          {secondary && `, helped by ${withAnd(secondary)}`}
        </Txt>
      )}

      {best && (
        <View style={styles.section}>
          <View style={styles.line}>
            <Txt style={styles.grow}>{tracking === 'duration' ? 'Longest' : 'Best set'}</Txt>
            <Big size={20}>{showSet(tracking, best, unit)}</Big>
          </View>
          {strongest > 0 && (
            <View style={styles.line}>
              <Txt style={styles.grow}>Estimated one-rep max</Txt>
              <Big size={20}>
                {showNumber(strongest)} {unit}
              </Big>
            </View>
          )}
        </View>
      )}

      <Txt kind="section" accessibilityRole="header" style={styles.heading}>
        Your sets
      </Txt>
      {past.length === 0 && <Txt quiet>Nothing yet. Every time you do this exercise, its sets show up here.</Txt>}
      {past.slice(0, showAll ? undefined : firstShown).map((time) => (
        <View key={time.id}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/workout/[id]', params: { id: time.workoutId } })}
            style={({ pressed }) => [styles.time, pressed && styles.pressed]}>
            <View style={styles.line}>
              <Txt style={[styles.grow, styles.day]}>{dayLabel(time.day)}</Txt>
              <Txt kind="small" quiet>
                {time.workoutName}
              </Txt>
            </View>
            <Txt style={styles.sets}>
              {time.sets
                .map((set) => showSet(tracking, set, unit, true) + (set.type === 'warmup' ? ' warm-up' : ''))
                .join('   ')}
            </Txt>
          </Pressable>
          <Rule />
        </View>
      ))}
      {!showAll && past.length > firstShown && (
        <Button look="plain" label={`Show all ${past.length}`} onPress={() => setShowAll(true)} />
      )}

      {instructions && (
        <>
          <Txt kind="section" accessibilityRole="header" style={styles.heading}>
            How to do it
          </Txt>
          {instructions.split('\n').map((step, i) => (
            <View key={i} style={styles.step}>
              <Txt quiet style={styles.number}>
                {i + 1}
              </Txt>
              <Txt style={styles.grow}>{step}</Txt>
            </View>
          ))}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8, paddingTop: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  heading: { paddingTop: 24, paddingBottom: 6 },
  time: { paddingVertical: 10, gap: 2 },
  day: { fontWeight: '600' },
  sets: { fontVariant: ['tabular-nums'] },
  step: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  number: { width: 22, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

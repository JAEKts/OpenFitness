import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Button, Header, Heading, Page, Txt } from '@/components/ui';
import { addProgram } from '@/db/programs';
import { plannedText, programs } from '@/lib/programs';
import { useSave } from '@/state/database';
import { say } from '@/state/toast';

/** One program: who it's for, and what's in every workout. */
export default function ProgramPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const program = programs.find((one) => one.id === id) ?? programs[0]!;
  const { name, days, about, needs, workouts } = program;

  function add() {
    save(({ db }) => addProgram(db, program));
    say(`Added ${name} to your templates`);
    router.dismissTo({ pathname: '/workouts', params: { view: 'start' } });
  }

  return (
    <Page header={<Header back title={name} />}>
      <View style={styles.about}>
        <Txt kind="strong">{days}</Txt>
        <Txt>{about}</Txt>
        <Txt quiet>You need: {needs.charAt(0).toLowerCase() + needs.slice(1)}.</Txt>
        <Button label="Add to my templates" onPress={add} />
      </View>
      {workouts.map((workout) => (
        <Card key={workout.name}>
          <Heading inside>{workout.name}</Heading>
          {workout.exercises.map((planned) => (
            <View key={planned.exercise} accessible style={styles.line}>
              <Txt style={styles.grow}>{planned.exercise}</Txt>
              <Txt quiet style={styles.number}>
                {plannedText(planned)}
              </Txt>
            </View>
          ))}
        </Card>
      ))}
      <Txt kind="small" quiet>
        Start with a weight you could lift two or three more times than it says. Once you get to the top of the range in
        every set, go up a little: the app tells you when.
      </Txt>
    </Page>
  );
}

const styles = StyleSheet.create({
  about: { gap: 8, paddingBottom: 16 },
  line: { flexDirection: 'row', gap: 16 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
});

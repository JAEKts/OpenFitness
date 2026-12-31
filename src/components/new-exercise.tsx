import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, Choice, Txt } from '@/components/ui';
import { createExercise } from '@/db/exercises';
import { musclesIn } from '@/lib/muscles';
import { type Tracking, trackingLabel } from '@/lib/tracking';
import { useSave } from '@/state/database';

type MuscleGroup = keyof typeof musclesIn;

/** Two questions about an exercise that isn't in the list, and then it is. The name is null while it's closed. */
export function NewExercise({
  name,
  onClose,
  onMade,
}: {
  name: string | null;
  onClose: () => void;
  onMade: (id: string) => void;
}) {
  const save = useSave();
  const [group, setGroup] = useState<MuscleGroup | ''>('');

  function create(tracking: Tracking) {
    const muscle = group === '' ? null : musclesIn[group][0];
    onMade(save(({ db }) => createExercise(db, name!, tracking, muscle)));
    setGroup('');
  }

  return (
    <Sheet open={name !== null} onClose={onClose} title={name ?? ''}>
      <Txt kind="section" heading>
        Muscle group
      </Txt>
      <Choice
        options={(Object.keys(musclesIn) as MuscleGroup[]).map((name) => ({ value: name, label: name }))}
        value={group}
        onChange={(name) => setGroup(name === group ? '' : name)}
      />
      <Txt kind="section" heading style={styles.question}>
        What do you log for it?
      </Txt>
      {(Object.keys(trackingLabel) as Tracking[]).map((tracking) => (
        <Button key={tracking} look="outlined" label={trackingLabel[tracking]} onPress={() => create(tracking)} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({ question: { paddingTop: 12 } });

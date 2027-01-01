import { useState } from 'react';

import { Sheet } from '@/components/sheet';
import { Button, Choice, Heading } from '@/components/ui';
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
      <Heading inside>Muscle group</Heading>
      <Choice
        options={(Object.keys(musclesIn) as MuscleGroup[]).map((name) => ({ value: name, label: name }))}
        value={group}
        onChange={(name) => setGroup(name === group ? '' : name)}
      />
      <Heading inside>What do you log for it?</Heading>
      {(Object.keys(trackingLabel) as Tracking[]).map((tracking) => (
        <Button key={tracking} look="tonal" label={trackingLabel[tracking]} onPress={() => create(tracking)} />
      ))}
    </Sheet>
  );
}

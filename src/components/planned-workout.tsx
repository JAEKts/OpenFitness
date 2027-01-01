import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Rows } from '@/components/card';
import { Tap, wide } from '@/components/tap';
import { type Plan, TemplateSheet } from '@/components/template-sheet';
import { Big, big, Txt } from '@/components/ui';
import { startWorkout } from '@/db/workouts';
import { today } from '@/lib/dates';
import { openPage } from '@/lib/open-page';
import type { Units } from '@/lib/units';
import { useSave } from '@/state/database';

/** The workout that someone planned for today, in the place where it will be once it's done. */
export function PlannedWorkout({ plan, units }: { plan: Plan; units: Units }) {
  const save = useSave();
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Rows>
        <Tap
          accessibilityRole="button"
          accessibilityHint="Shows what’s in it"
          onPress={() => setOpen(true)}
          style={[wide, styles.workout]}>
          <Big size={big.line}>{plan.name}</Big>
          <Txt kind="small" quiet>
            Planned
          </Txt>
        </Tap>
      </Rows>
      <TemplateSheet
        plan={isOpen ? plan : null}
        units={units}
        running={null}
        onClose={() => setOpen(false)}
        onStart={({ id, name }) => {
          setOpen(false);
          const workout = save(({ db }) => startWorkout(db, today(), name, { holder: 'template', id }));
          openPage({ pathname: '/workout/[id]', params: { id: workout } });
        }}
        onEdit={({ id }) => {
          setOpen(false);
          openPage({ pathname: '/template/[id]', params: { id } });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  workout: { gap: 4, paddingVertical: 12 },
});

import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { allExercises } from '@/db/exercises';
import { foodCount } from '@/db/foods';
import { getWeightUnit, setWeightUnit } from '@/db/profile';
import { getTargets } from '@/db/targets';
import { dayInText, today } from '@/lib/dates';
import { pickBytes, saveFile } from '@/lib/files';
import { showNumber } from '@/lib/numbers';
import { withAnd } from '@/lib/text';
import { type Contents, getContents, openCopy } from '@/state/backup';
import { useBackup, useQuery, useSave } from '@/state/database';
import { useTheme } from '@/theme';

export default function Settings() {
  const save = useSave();
  const { unit, foods, exercises, targets } = useQuery(
    ({ db, ref }) => ({
      unit: getWeightUnit(db),
      foods: foodCount(ref),
      exercises: allExercises(db).length,
      targets: getTargets(db, today()),
    }),
    [],
  );
  const name = Constants.expoConfig?.name;

  return (
    <Page header={<Header back title="Settings" />}>
      <LinkRow
        label="Daily targets"
        detail={targets ? `${showNumber(targets.kcal)} kcal` : 'Not set'}
        onPress={() => router.push('/targets')}
      />
      <Rule />
      <LinkRow label="Import from Strong" onPress={() => router.push('/import-strong')} />
      <Rule />
      <YourData />
      <Rule />
      <View style={styles.section}>
        <Txt kind="section">Weights</Txt>
        <Choice
          options={[
            { value: 'kg', label: 'Kilograms' },
            { value: 'lb', label: 'Pounds' },
          ]}
          value={unit}
          onChange={(next) => save(({ db }) => setWeightUnit(db, next))}
        />
        <Txt quiet>Numbers you’ve already logged keep the unit you typed them in.</Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section">Where the lists come from</Txt>
        <Txt>
          {foods === 0 ? 'Foods' : `${showNumber(foods)} foods`} from USDA FoodData Central, and {exercises} exercises,
          most of them from free-exercise-db. Both are in the public domain and work offline.
        </Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section">
          {name} {Constants.expoConfig?.version}
        </Txt>
        <Txt>
          Free software under the GNU Affero General Public License, version 3 or later. It comes with no warranty.
        </Txt>
      </View>
    </Page>
  );
}

/** "3 workouts, 41 foods and 6 weigh-ins" */
function describe({ workouts, foods, weighIns }: Contents): string {
  const parts = Object.entries({ workout: workouts, food: foods, 'weigh-in': weighIns })
    .filter(([, n]) => n > 0)
    .map(([word, n]) => `${showNumber(n)} ${word}${n === 1 ? '' : 's'}`);
  return withAnd(parts.join(', ')) || 'nothing logged yet';
}

/** Saving a copy of everything, and going back to one. */
function YourData() {
  const theme = useTheme();
  const backup = useBackup();
  const now = useQuery(({ db }) => getContents(db), []);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [found, setFound] = useState<{ copy: SQLiteDatabase; contents: Contents } | null>(null);

  const attempt = async (task: () => Promise<void>) => {
    setNote(null);
    try {
      await task();
    } catch (error) {
      setNote({ text: (error as Error).message, bad: true });
    }
  };

  const saveCopy = () =>
    attempt(async () => {
      const file = `openfitness-${today()}.db`;
      if (await saveFile(file, 'application/octet-stream', await backup.make())) {
        setNote({ text: `Saved ${file} with ${describe(now)}.`, bad: false });
      }
    });

  const chooseCopy = () =>
    attempt(async () => {
      const bytes = await pickBytes();
      if (!bytes) return;
      const copy = await openCopy(bytes);
      setFound({ copy, contents: getContents(copy) });
    });

  function forget() {
    found?.copy.closeAsync();
    setFound(null);
  }

  const replace = () =>
    attempt(async () => {
      if (!found) return;
      await backup.restore(found.copy);
      setNote({ text: `Restored ${describe(found.contents)}.`, bad: false });
      forget();
    });

  return (
    <View style={styles.section}>
      <Txt kind="section">Your data</Txt>
      <Txt quiet>
        Everything stays on this phone, so save a copy now and then. You pick the folder, such as Documents.
      </Txt>
      <Button look="outlined" label="Save a copy" onPress={saveCopy} />
      <Button look="outlined" label="Restore a copy" onPress={chooseCopy} />
      {note && (
        <Txt accessibilityLiveRegion="polite" style={{ color: note.bad ? theme.red : theme.ink }}>
          {note.text}
        </Txt>
      )}
      <Sheet
        open={found !== null}
        onClose={forget}
        title="Replace everything in the app?"
        text={
          found
            ? `The copy has ${describe(found.contents)}` +
              (found.contents.lastDay ? `, the latest from ${dayInText(found.contents.lastDay)}. ` : '. ') +
              `The app has ${describe(now)}, which will be gone.`
            : ''
        }>
        <Button label="Replace everything" onPress={replace} />
        <Button look="outlined" label="Keep what’s in the app" onPress={forget} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: 10, paddingVertical: 20 } });

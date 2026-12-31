import type { SQLiteDatabase } from 'expo-sqlite';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, Notices, Txt } from '@/components/ui';
import { dayInText, today } from '@/lib/dates';
import { pickBytes, saveFile } from '@/lib/files';
import { showNumber } from '@/lib/numbers';
import { withAnd } from '@/lib/text';
import { type Contents, getContents, openCopy } from '@/state/backup';
import { useBackup, useQuery } from '@/state/database';
import { useTheme } from '@/theme';

/** "3 workouts, 41 foods and 6 weigh-ins" */
function describe({ workouts, foods, weighIns }: Contents): string {
  const parts = Object.entries({ workout: workouts, food: foods, 'weigh-in': weighIns })
    .filter(([, n]) => n > 0)
    .map(([word, n]) => `${showNumber(n)} ${word}${n === 1 ? '' : 's'}`);
  return withAnd(parts.join(', ')) || 'nothing logged yet';
}

/**
 * Saving a copy of everything, and going back to one. On a new phone there's nothing to save yet, so
 * the setup shows only the way back.
 */
export function YourData({ newPhone = false }: { newPhone?: boolean }) {
  const theme = useTheme();
  const backup = useBackup();
  const now = useQuery(({ db }) => getContents(db), []);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [found, setFound] = useState<{ copy: SQLiteDatabase; contents: Contents } | null>(null);
  const empty = now.lastDay === null;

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

  const restore = () =>
    attempt(async () => {
      if (!found) return;
      setFound(null);
      await backup.restore(found.copy).finally(() => found.copy.closeAsync());
      setNote({ text: `Restored ${describe(found.contents)}.`, bad: false });
    });

  return (
    <View style={!newPhone && styles.section}>
      {!newPhone && (
        <>
          <Txt kind="section" heading>
            A copy of everything
          </Txt>
          <Txt quiet>
            The app keeps everything on this phone, so save a copy now and then.{' '}
            {Platform.OS === 'ios'
              ? 'Keep it in the Files app, or send it to your computer.'
              : 'You pick the folder, such as Documents.'}{' '}
            If your phone makes backups of its own, they can include what you log.
          </Txt>
          <Button look="outlined" label="Save a copy" onPress={saveCopy} />
        </>
      )}
      <Button
        look={newPhone ? 'plain' : 'outlined'}
        label={newPhone ? 'Restore a copy from another phone' : 'Restore a copy'}
        onPress={chooseCopy}
      />
      <Notices>{note && <Txt style={{ color: note.bad ? theme.problem : theme.ink }}>{note.text}</Txt>}</Notices>
      <Sheet
        open={found !== null}
        onClose={forget}
        title={empty ? 'Restore this copy?' : 'Replace everything in the app?'}
        text={
          found
            ? `The copy has ${describe(found.contents)}` +
              (found.contents.lastDay ? `, the latest from ${dayInText(found.contents.lastDay)}.` : '.') +
              (empty ? '' : ` The app has ${describe(now)}, which will be gone.`)
            : ''
        }>
        <Button label={empty ? 'Restore it' : 'Replace everything'} onPress={restore} />
        <Button look="outlined" label={empty ? 'Not now' : 'Keep what’s in the app'} onPress={forget} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: 10, paddingVertical: 20 } });

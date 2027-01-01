import type { SQLiteDatabase } from 'expo-sqlite';
import { useState } from 'react';
import { Platform } from 'react-native';

import { Card } from '@/components/card';
import { Section } from '@/components/section';
import { Sheet } from '@/components/sheet';
import { Button, Notices, SwitchRow, Txt } from '@/components/ui';
import { countPhotos } from '@/db/photos';
import { changeSettings } from '@/db/settings';
import { dayInText, today } from '@/lib/dates';
import { pickBytes, saveFile } from '@/lib/files';
import { showNumber } from '@/lib/numbers';
import { withAnd } from '@/lib/text';
import { type Contents, getContents, openCopy } from '@/state/backup';
import { useBackup, useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

/** "3 workouts, 41 foods, 6 weigh-ins and 12 photos" */
function describe({ workouts, foods, weighIns }: Contents, photos = 0): string {
  const parts = Object.entries({ workout: workouts, food: foods, 'weigh-in': weighIns, photo: photos })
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
  const save = useSave();
  const { copyPhotos } = useSettings();
  const { now, photos } = useQuery((data) => ({ now: getContents(data.db), photos: countPhotos(data.photos) }), []);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [found, setFound] = useState<{ copy: SQLiteDatabase; contents: Contents; photos: number } | null>(null);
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
        setNote({ text: `Saved ${file} with ${describe(now, copyPhotos ? photos : 0)}.`, bad: false });
      }
    });

  const chooseCopy = () =>
    attempt(async () => {
      const bytes = await pickBytes();
      if (!bytes) return;
      const copy = await openCopy(bytes);
      setFound({ copy, contents: getContents(copy), photos: countPhotos(copy) });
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
      setNote({ text: `Restored ${describe(found.contents, found.photos)}.`, bad: false });
    });

  const restoring = (
    <>
      <Button
        look={newPhone ? 'plain' : 'tonal'}
        label={newPhone ? 'Restore a copy from another phone' : 'Restore a copy'}
        onPress={chooseCopy}
      />
      <Notices>{note && <Txt style={{ color: note.bad ? theme.problem : theme.ink }}>{note.text}</Txt>}</Notices>
    </>
  );
  return (
    <>
      {newPhone ? (
        restoring
      ) : (
        <Section title="A copy of everything">
          <Card>
            <Txt quiet>
              The app keeps everything on this phone, so save a copy now and then.{' '}
              {Platform.OS === 'ios'
                ? 'Keep it in the Files app, or send it to your computer.'
                : 'You pick the folder, such as Documents.'}{' '}
              If your phone makes backups of its own, they can include what you log.
            </Txt>
            {photos > 0 && (
              <SwitchRow
                label={photos === 1 ? 'With your photo in it' : `With your ${showNumber(photos)} photos in it`}
                detail="A copy has no password, so anyone who gets it can open it"
                checked={copyPhotos}
                onChange={(on) => save(({ db }) => changeSettings(db, { copyPhotos: on }))}
              />
            )}
            <Button look="tonal" label="Save a copy" onPress={saveCopy} />
            {restoring}
          </Card>
        </Section>
      )}
      <Sheet
        open={found !== null}
        onClose={forget}
        title={empty ? 'Restore this copy?' : 'Replace everything in the app?'}
        text={
          found
            ? `The copy has ${describe(found.contents, found.photos)}` +
              (found.contents.lastDay ? `, the latest from ${dayInText(found.contents.lastDay)}.` : '.') +
              (empty ? '' : ` The app has ${describe(now, found.photos > 0 ? photos : 0)}, which will be gone.`) +
              (photos > 0 && found.photos === 0 ? ' Your photos stay, since there are none in the copy.' : '')
            : ''
        }>
        <Button label={empty ? 'Restore it' : 'Replace everything'} onPress={restore} />
        <Button look="tonal" label={empty ? 'Not now' : 'Keep what’s in the app'} onPress={forget} />
      </Sheet>
    </>
  );
}

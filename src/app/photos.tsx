import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PhotoImage } from '@/components/photo-image';
import { Button, Header, Notices, Page, Txt } from '@/components/ui';
import { addPhoto, comparable, getPhotos, getPicture } from '@/db/photos';
import { dayLabel, shortDate, today } from '@/lib/dates';
import { pickPictures, saveFiles } from '@/lib/files';
import { openPage } from '@/lib/open-page';
import { poses } from '@/lib/poses';
import { readPicture } from '@/lib/read-picture';
import { useDatabases, useListQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';
import { PhotoCamera, shrink } from '../../modules/photo-camera';

/** How many show at first. */
const firstShown = 24;

/** Photos of yourself over time. They're in the app only, and not in the phone's gallery. */
export default function Photos() {
  const own = useDatabases().photos;
  const save = useSave();
  const photos = useListQuery((data) => getPhotos(data.photos), []);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const hasSides = photos.some(({ pose }) => pose !== photos[0]!.pose);

  async function pick() {
    setProblem(null);
    const picked = await pickPictures();
    if (picked.length === 0) return;
    setBusy(true);
    const added: string[] = [];
    for (const { uri, day } of picked) {
      try {
        const picture = await readPicture(uri);
        const taken = day !== null && day <= today() ? day : today();
        added.push(save((data) => addPhoto(data.photos, { day: taken, pose: 'front' }, picture)));
      } catch {
        // The others can still be fine. Which ones aren't is in the line below.
      }
    }
    setBusy(false);
    const missing = picked.length - added.length;
    if (missing > 0) {
      setProblem(missing === 1 ? 'One picture couldn’t be read.' : `${missing} pictures couldn’t be read.`);
    }
    if (picked.length === 1 && added[0]) openPage({ pathname: '/photo', params: { id: added[0] } });
    else if (added.length > 0) say(added.length === 1 ? 'Added one photo' : `Added ${added.length} photos`);
  }

  async function saveAll() {
    setProblem(null);
    try {
      const saved = await saveFiles(
        'image/jpeg',
        photos.map(({ id, day, pose }, place) => {
          // A second one of the same day gets a number, or it would take the place of the first.
          const same = photos.slice(0, place).filter((other) => other.day === day && other.pose === pose).length;
          const name = `OpenFitness ${day} ${pose}${same > 0 ? ` ${same + 1}` : ''}.jpg`;
          return { name, read: () => getPicture(own, id, 'image')! };
        }),
      );
      if (saved) say(photos.length === 1 ? 'Saved one photo' : `Saved ${photos.length} photos`);
    } catch (error) {
      setProblem(`They couldn’t be saved. ${(error as Error).message}`);
    }
  }

  return (
    <Page header={<Header back title="Photos" />}>
      <View style={styles.actions}>
        {photos.length === 0 && (
          <Txt quiet>
            Take one every few weeks, in the same light and from the same distance. They’re only in this app and in your
            copies, not in the phone’s gallery.
          </Txt>
        )}
        {shrink === null && <Txt>Photos need Android 9 or newer.</Txt>}
        {PhotoCamera !== null && (
          <Button icon="camera-outline" label="Take a photo" onPress={() => openPage('/photo-camera')} />
        )}
        {shrink !== null && (
          <Button
            look="outlined"
            icon="images-outline"
            label={isBusy ? 'Adding…' : 'Add from the phone'}
            disabled={isBusy}
            onPress={pick}
          />
        )}
        {comparable(photos).size > 0 && (
          <Button
            look="outlined"
            icon="swap-horizontal-outline"
            label="Compare two days"
            onPress={() => openPage('/compare-photos')}
          />
        )}
        <Notices>{problem && <Txt>{problem}</Txt>}</Notices>
      </View>
      <View style={styles.photos}>
        {photos.slice(0, showAll ? undefined : firstShown).map(({ id, day, pose }) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${dayLabel(day)}, ${poses[pose].toLowerCase()}`}
            onPress={() => openPage({ pathname: '/photo', params: { id } })}
            style={({ pressed }) => [styles.photo, pressed && styles.pressed]}>
            <PhotoImage id={id} size="small" />
            <Txt kind="small">{shortDate(day)}</Txt>
            {hasSides && (
              <Txt kind="small" quiet>
                {poses[pose]}
              </Txt>
            )}
          </Pressable>
        ))}
      </View>
      {!showAll && photos.length > firstShown && (
        <Button look="outlined" label={`Show all ${photos.length} photos`} onPress={() => setShowAll(true)} />
      )}
      {photos.length > 0 && (
        <Button look="plain" icon="folder-outline" label="Save them all in a folder" onPress={saveAll} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 12, paddingBottom: 8 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, rowGap: 16, paddingVertical: 12 },
  photo: { width: '31%', gap: 2 },
  pressed: { opacity: 0.6 },
});

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PhotoImage } from '@/components/photo-image';
import { PickDay } from '@/components/pick-day';
import { Sheet } from '@/components/sheet';
import { Button, Choice, Header, Notices, Page, Txt } from '@/components/ui';
import { changePhoto, deletePhoto, getPhoto, getPicture } from '@/db/photos';
import { dayInText, dayLabel } from '@/lib/dates';
import { saveFile } from '@/lib/files';
import { goBack } from '@/lib/go-back';
import { allPoses, poses } from '@/lib/poses';
import { useDatabases, useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

/** One photo, with its day and what it shows. */
export default function PhotoPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const own = useDatabases().photos;
  const save = useSave();
  const photo = useQuery((data) => getPhoto(data.photos, id), [id]);
  const [isPicking, setPicking] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (photo === null) return <Page header={<Header back title="Photo" />}>{null}</Page>; // just deleted
  const { day, pose } = photo;

  async function saveOut() {
    setProblem(null);
    try {
      if (await saveFile(`OpenFitness ${day} ${pose}.jpg`, 'image/jpeg', getPicture(own, id, 'image')!)) say('Saved');
    } catch (error) {
      setProblem(`It couldn’t be saved. ${(error as Error).message}`);
    }
  }

  return (
    <Page header={<Header back title={dayLabel(day)} />}>
      <View style={styles.content}>
        <PhotoImage id={id} size="image" whole label={`${poses[pose]}, ${dayInText(day)}`} />
        <Choice
          options={allPoses.map((value) => ({ value, label: poses[value] }))}
          value={pose}
          onChange={(next) => save((data) => changePhoto(data.photos, { id, day, pose: next }))}
        />
        <View>
          <Button look="plain" icon="calendar-outline" label="Change the day" onPress={() => setPicking(true)} />
          <Button look="plain" icon="download-outline" label="Save it as a picture" onPress={saveOut} />
          <Button look="plain" icon="trash-outline" label="Delete" onPress={() => setDeleting(true)} />
        </View>
        <Notices>{problem && <Txt>{problem}</Txt>}</Notices>
      </View>
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        day={day}
        title="Taken on which day?"
        onChoose={(next) => {
          save((data) => changePhoto(data.photos, { id, day: next, pose }));
          setPicking(false);
        }}
      />
      <Sheet
        open={isDeleting}
        onClose={() => setDeleting(false)}
        title="Delete this photo?"
        text="It can’t be brought back. Copies you saved before still have it.">
        <Button
          label="Delete photo"
          onPress={() => {
            setDeleting(false);
            save((data) => deletePhoto(data.photos, id));
            say('Photo deleted');
            goBack();
          }}
        />
        <Button look="outlined" label="Keep it" onPress={() => setDeleting(false)} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingTop: 4 } });

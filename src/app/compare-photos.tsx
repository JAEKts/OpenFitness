import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Empty } from '@/components/art';
import { Card } from '@/components/card';
import { PhotoImage } from '@/components/photo-image';
import { Choice, Header, IconButton, Page, Txt } from '@/components/ui';
import { comparable, getPhotos, type Photo } from '@/db/photos';
import { getWeightUnit } from '@/db/profile';
import { weighIns } from '@/db/progress';
import { type Day, dayInText, dayLabel, dayNumber } from '@/lib/dates';
import { apartText } from '@/lib/compare';
import { type Pose, poses } from '@/lib/poses';
import { smooth } from '@/lib/trend';
import { showWeight } from '@/lib/units';
import { useQuery } from '@/state/database';
import { between } from '@/theme';

/** Two photos next to each other: the first and the latest, or any two days in between. */
export default function ComparePhotos() {
  const { sets, trend, unit } = useQuery(
    ({ db, photos: own }) => ({
      sets: comparable(getPhotos(own)),
      trend: smooth(weighIns(db)),
      unit: getWeightUnit(db),
    }),
    [],
  );
  const [chosen, setChosen] = useState<Pose | null>(null);
  const [places, setPlaces] = useState<{ left: number; right: number } | null>(null);
  const pose = chosen !== null && sets.has(chosen) ? chosen : [...sets.keys()][0];
  const photos = pose === undefined ? [] : sets.get(pose)!;
  const { left, right } = places ?? { left: 0, right: photos.length - 1 };
  const [before, after] = [photos[left], photos[right]];

  /** The weight around that day, without the daily swings. */
  function weightOn(day: Day): number | null {
    const near = trend.findLast((point) => point.day <= day);
    return near && dayNumber(day) - dayNumber(near.day) <= 14 ? near.value : null;
  }
  const side = (photo: Photo, place: number, go: (to: number) => void, from: number, to: number) => {
    const weight = weightOn(photo.day);
    return (
      <View style={styles.side}>
        <PhotoImage id={photo.id} size="image" label={`${poses[photo.pose]}, ${dayInText(photo.day)}`} />
        <View style={styles.arrows}>
          <IconButton label="Earlier" icon="chevron-back" disabled={place <= from} onPress={() => go(place - 1)} />
          <IconButton label="Later" icon="chevron-forward" disabled={place >= to} onPress={() => go(place + 1)} />
        </View>
        <Txt kind="strong">{dayLabel(photo.day)}</Txt>
        {weight !== null && <Txt quiet>{showWeight(weight, 'kg', unit)}</Txt>}
      </View>
    );
  };

  return (
    <Page header={<Header back title="Compare" />}>
      {before && after ? (
        <View style={styles.content}>
          {sets.size > 1 && (
            <Choice
              options={[...sets.keys()].map((value) => ({ value, label: poses[value] }))}
              value={pose!}
              onChange={(next) => {
                setChosen(next);
                setPlaces(null);
              }}
            />
          )}
          <View style={styles.pair}>
            {side(before, left, (to) => setPlaces({ left: to, right }), 0, right - 1)}
            {side(after, right, (to) => setPlaces({ left, right: to }), left + 1, photos.length - 1)}
          </View>
          <Card>
            <Txt kind="strong">{apartText(before.day, after.day, weightOn(before.day), weightOn(after.day), unit)}</Txt>
          </Card>
        </View>
      ) : (
        <Empty
          art="camera"
          title="Nothing to compare yet"
          text="Once there are photos from two days, you can put them next to each other here."
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: between },
  pair: { flexDirection: 'row', gap: 8 },
  side: { flex: 1 },
  arrows: { flexDirection: 'row', justifyContent: 'space-between' },
});

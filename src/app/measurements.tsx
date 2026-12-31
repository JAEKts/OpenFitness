import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, CheckRow, Header, LinkRow, Page, Rule } from '@/components/ui';
import { latestMeasurements } from '@/db/measurements';
import { getPhotos } from '@/db/photos';
import { getUnits } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { dayInText, dayLabel } from '@/lib/dates';
import { allMeasures, chosenMeasures, lengthUnit, type MeasureKind, measures, showMeasure } from '@/lib/measures';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** Everything about your body besides its weight, each with its latest number. */
export default function Measurements() {
  const save = useSave();
  const settings = useSettings();
  const [isChoosing, setChoosing] = useState(false);
  const { latest, units, photos } = useQuery(
    ({ db, photos: own }) => ({ latest: latestMeasurements(db), units: getUnits(db), photos: getPhotos(own) }),
    [],
  );
  const length = lengthUnit(units.weight, units.height);
  const measured = latest.map(({ kind }) => kind);
  const shown = chosenMeasures(settings.measures, measured);

  function choose(kind: MeasureKind, on: boolean) {
    const next = allMeasures.filter((one) => (one === kind ? on : shown.includes(one)));
    save(({ db }) => changeSettings(db, { measures: next.join() }));
  }

  return (
    <Page header={<Header back title="Measurements" />}>
      {shown.map((kind) => {
        const last = latest.find((one) => one.kind === kind);
        return (
          <View key={kind}>
            <LinkRow
              label={measures[kind].name}
              detail={last ? `${showMeasure(last, length)}, ${dayLabel(last.day)}` : 'Not measured yet'}
              onPress={() => openPage({ pathname: '/measure', params: { kind } })}
            />
            <Rule />
          </View>
        );
      })}
      <View style={styles.choose}>
        <Button look="outlined" label="Choose what to measure" onPress={() => setChoosing(true)} />
      </View>
      <Sheet open={isChoosing} onClose={() => setChoosing(false)} title="What to measure">
        <View>
          {allMeasures.map((kind) => (
            <CheckRow
              key={kind}
              label={measures[kind].name}
              // What has been measured stays in the list, so nothing gets lost.
              detail={measured.includes(kind) ? 'Has measurements' : undefined}
              checked={shown.includes(kind)}
              onChange={(on) => choose(kind, on)}
            />
          ))}
        </View>
      </Sheet>
      <Rule />
      <LinkRow
        label="Photos"
        detail={
          photos.length === 0
            ? 'Take one now and then, and put them side by side'
            : `The last from ${dayInText(photos[0]!.day)}`
        }
        onPress={() => openPage('/photos')}
      />
    </Page>
  );
}

const styles = StyleSheet.create({ choose: { paddingVertical: 16 } });

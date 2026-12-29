import { StyleSheet, View } from 'react-native';

import { CheckRow, Header, Page, Rule, Txt } from '@/components/ui';
import { possibleKeyLifts, setKeyLift } from '@/db/exercises';
import { useQuery, useSave } from '@/state/database';

/** Picks the lifts that make up the strength line in Progress. */
export default function KeyLifts() {
  const save = useSave();
  const lifts = useQuery(({ db }) => possibleKeyLifts(db), []);
  return (
    <Page header={<Header back title="Key lifts" />}>
      <View style={styles.intro}>
        <Txt>
          Pick the lifts you want to get stronger at. Three to five that you do every week work best, such as a squat, a
          press and a row.
        </Txt>
        <Txt quiet>
          Together they make the strength line in Progress. It goes by your best estimated one-rep max each week, so
          only sets of 12 reps or fewer count.
        </Txt>
      </View>
      {lifts.length === 0 && <Txt quiet>Nothing yet. The exercises you do with a weight show up here.</Txt>}
      {lifts.map(({ id, name, isKeyLift, times }) => (
        <View key={id}>
          <Rule />
          <CheckRow
            label={name}
            detail={times === 1 ? 'In 1 workout' : `In ${times} workouts`}
            checked={isKeyLift === 1}
            onChange={(on) => save(({ db }) => setKeyLift(db, id, on))}
          />
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({ intro: { gap: 8, paddingBottom: 16 } });

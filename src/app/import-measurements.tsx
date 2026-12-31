import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Header, Notices, Page, Txt } from '@/components/ui';
import { importMeasurements, newMeasurements } from '@/db/import-measurements';
import { dayInText } from '@/lib/dates';
import { pickText } from '@/lib/files';
import { goBack } from '@/lib/go-back';
import { allMeasures, measures } from '@/lib/measures';
import { type ReadMeasurement, readMeasurements } from '@/lib/read-measurements';
import { withAnd } from '@/lib/text';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

const plural = (n: number) => (n === 1 ? 'One measurement' : `${n.toLocaleString()} measurements`);

/** Brings body weight and measurements over from another app's file. */
export default function ImportMeasurements() {
  const save = useSave();
  const [read, setRead] = useState<{ found: ReadMeasurement[]; skipped: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const found = read?.found ?? [];
  const fresh = useQuery(({ db }) => newMeasurements(db, found).length, [read]);
  const days = found.map(({ day }) => day).sort();
  const kinds = [
    ...(found.some(({ kind }) => kind === 'weight') ? ['body weight'] : []),
    ...allMeasures.flatMap((kind) => (found.some((one) => one.kind === kind) ? measures[kind].name.toLowerCase() : [])),
    ...new Set(found.flatMap((one) => (one.kind === 'own' ? one.name : []))),
  ];

  async function choose() {
    setProblem(null);
    try {
      const text = await pickText();
      if (text === null) return;
      const next = readMeasurements(text);
      setRead(next);
      if (next.found.length === 0) setProblem('There are no measurements in this file.');
    } catch (error) {
      setRead(null);
      setProblem((error as Error).message);
    }
  }

  function confirm() {
    const added = save(({ db }) => importMeasurements(db, found));
    say(`${plural(added)} added`);
    goBack();
  }

  return (
    <Page header={<Header back title="Import measurements" />}>
      <View style={styles.content}>
        <Txt quiet>In Hevy, go to Settings, Export & Import Data, Export Data, then Export Measurements.</Txt>
        <Txt quiet>
          Any other .csv file works too, if it has a column with the date and one for each measurement, such as “waist
          (in)”.
        </Txt>
        <Button look={found.length > 0 ? 'outlined' : 'filled'} label="Choose the file" onPress={choose} />
        <Notices>{problem && <Txt>{problem}</Txt>}</Notices>
        {read && found.length > 0 && (
          <>
            <Txt>
              {plural(found.length)} from {dayInText(days[0]!)} to {dayInText(days.at(-1)!)}:{' '}
              {withAnd(kinds.join(', '))}.
              {fresh < found.length &&
                ` ${fresh === 0 ? 'All of them are' : `${(found.length - fresh).toLocaleString()} are`} from a day that already has one, and those stay as they are here.`}
            </Txt>
            {read.skipped.length > 0 && <Txt quiet>Left out: {read.skipped.join(', ')}.</Txt>}
            <Button
              label={fresh === 0 ? 'Nothing new to import' : `Import ${fresh.toLocaleString()}`}
              disabled={fresh === 0}
              onPress={confirm}
            />
          </>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({ content: { gap: 14, paddingTop: 4 } });

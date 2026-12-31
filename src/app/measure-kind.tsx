import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { TextBox } from '@/components/text-box';
import { Button, Header, Page, Txt } from '@/components/ui';
import { addMeasure, changeMeasure, ownMeasures } from '@/db/measurements';
import { goBack } from '@/lib/go-back';
import { allMeasures, measures } from '@/lib/measures';
import { useQuery, useSave } from '@/state/database';

/** Something of your own to measure: what it's called and what it's counted in. With `id`, one that's there already. */
export default function MeasureKindPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const save = useSave();
  const own = useQuery(({ db }) => ownMeasures(db), []);
  const start = own.find((one) => one.id === id);
  const [name, setName] = useState(start?.name ?? '');
  const [unit, setUnit] = useState(start?.unit ?? '');
  const second = useRef<TextInputInstance>(null);
  const taken = [...allMeasures.map((kind) => measures[kind]), ...own.filter((one) => one.id !== id)];
  const clash = taken.some((one) => one.name.toLowerCase() === name.trim().toLowerCase());

  function confirm() {
    if (name.trim() === '' || clash) return;
    save(({ db }) => {
      if (start) changeMeasure(db, start.id, name.trim(), unit.trim());
      else addMeasure(db, name.trim(), unit.trim());
    });
    goBack();
  }

  return (
    <Page header={<Header back title={start ? 'Change it' : 'New measurement'} />}>
      <View style={styles.content}>
        <View style={styles.field}>
          <Txt aria-hidden>Name</Txt>
          <TextBox
            label="Name"
            value={name}
            onChange={setName}
            onSubmitEditing={() => second.current?.focus()}
            submitBehavior="submit"
            returnKeyType="next"
            placeholder="Such as Sleep or Wrist"
            autoFocus={!start}
            autoCapitalize="sentences"
            maxLength={40}
            style={styles.box}
          />
          {clash && <Txt quiet>There’s one with this name already.</Txt>}
        </View>
        <View style={styles.field}>
          <Txt aria-hidden>Counted in</Txt>
          <TextBox
            ref={second}
            label="Counted in"
            value={unit}
            onChange={setUnit}
            onSubmitEditing={confirm}
            placeholder="Such as hours or in"
            autoCapitalize="none"
            maxLength={16}
            style={styles.box}
          />
          <Txt quiet>Leave this empty for a plain number, such as a score from 1 to 10.</Txt>
        </View>
        <Button label={start ? 'Save' : 'Add it'} disabled={name.trim() === '' || clash} onPress={confirm} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20, paddingTop: 8 },
  field: { gap: 6 },
  box: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, borderRadius: 10 },
});
